import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { nextReminderAt, pushSlotMinute, decidePush } from '../reminders.mjs';
import { buildReminder, buildTestReminder } from '../worker/pushTemplates.mjs';
import { normalizeSub } from '../worker/pushSend.js';
import { createEnv, LocalD1 } from './helpers/localWorker.mjs';
// Imported after localWorker registers the .sql loader hook.
const { runReminders } = await import('../worker/reminders.js');
const { default: entry } = await import('../worker/entry.js');

const HOUR = 3600000, DAY = 86400000;
const MIGRATION = readFileSync(new URL('../handoff/reminders-worker.sql', import.meta.url), 'utf8');
const VAPID = { VAPID_PUBLIC_KEY: 'BTestPublicKey', VAPID_PRIVATE_KEY: 'test-private-key', VAPID_SUBJECT: 'https://go-prepd.vercel.app' };
const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(16) } };
const WEB = 'https://go-prepd.vercel.app';

// Monday 5 Jan 2026 18:00 UTC.
const MONDAY_NOON = Date.UTC(2026, 0, 5, 12, 0, 0);
const MONDAY_DUE = Date.UTC(2026, 0, 5, 18, 0, 0);

function freshEnv() {
  const env = createEnv({ ...VAPID });
  return env;
}
function post(env, path, body, { cookie = '', ip = '203.0.113.20', origin = WEB } = {}) {
  const headers = { 'Content-Type': 'application/json', Origin: origin, 'CF-Connecting-IP': ip };
  if (cookie) headers.Cookie = 'prepd_sess=' + cookie;
  const req = new Request('https://prepd.ameeksinghv.workers.dev' + path, { method: 'POST', headers, body: JSON.stringify(body) });
  return entry.fetch(req, env, {});
}
const hash = s => createHash('sha256').update(s).digest('base64url');

test('timing: next local slot in a time zone, including DST changes', () => {
  assert.equal(nextReminderAt({ now: MONDAY_NOON, tz: 'UTC', days: [1], localMinute: 1080 }), MONDAY_DUE);
  assert.equal(nextReminderAt({ now: MONDAY_DUE, tz: 'UTC', days: [1], localMinute: 1080 }), MONDAY_DUE + 7 * DAY);
  // New York springs forward on 8 March 2026. 18:00 local is 22:00 UTC after the change.
  assert.equal(nextReminderAt({ now: Date.UTC(2026, 2, 7, 23, 0), tz: 'America/New_York', days: [0], localMinute: 1080 }), Date.UTC(2026, 2, 8, 22, 0));
  // New York falls back on 1 November 2026. 18:00 local is 23:00 UTC.
  assert.equal(nextReminderAt({ now: Date.UTC(2026, 9, 31, 23, 0), tz: 'America/New_York', days: [0], localMinute: 1080 }), Date.UTC(2026, 10, 1, 23, 0));
  // 02:30 does not exist on spring-forward day; use the later valid instant (03:30 local).
  assert.equal(nextReminderAt({ now: Date.UTC(2026, 2, 7, 23, 0), tz: 'America/New_York', days: [0], localMinute: 150 }), Date.UTC(2026, 2, 8, 7, 30));
  assert.equal(nextReminderAt({ now: MONDAY_NOON, tz: 'UTC', days: [1], localMinute: 1080 }) > MONDAY_NOON, true);
});

test('timing: stable stagger is 18:00 to 18:25 in five-minute steps', () => {
  for (let i = 0; i < 50; i++) {
    const m = pushSlotMinute('u:user-' + i);
    assert.equal(m >= 1080 && m <= 1105 && m % 5 === 0, true);
    assert.equal(m, pushSlotMinute('u:user-' + i));
  }
});

test('rules: local day, once per day, weekly cap and daily cap', () => {
  const base = { now: MONDAY_NOON, tz: 'UTC', days: [1, 2], maxPerWeek: 3, hasData: true, useFirst: 2, upcoming3: 0 };
  assert.equal(decidePush(base).send, true);
  assert.equal(decidePush({ ...base, now: Date.UTC(2026, 0, 5, 20, 0) }).send, true, 'decision is by local day; scheduler controls the slot');
  assert.equal(decidePush({ ...base, days: [0], tz: 'UTC' }).send, false);
  assert.equal(decidePush({ ...base, sent: [Date.UTC(2026, 0, 5, 8, 0)] }).send, false, 'once per local day');
  assert.equal(decidePush({ ...base, sent: [Date.UTC(2026, 0, 3, 18, 0), Date.UTC(2026, 0, 4, 18, 0), Date.UTC(2026, 0, 4, 19, 0)] }).send, false, 'weekly cap');
  assert.equal(decidePush({ ...base, maxPerWeek: 7, sent: [Date.UTC(2026, 0, 1, 18, 0), Date.UTC(2026, 0, 2, 18, 0), Date.UTC(2026, 0, 3, 18, 0), Date.UTC(2026, 0, 4, 18, 0)] }).send, true, 'daily cap allows 7');
});

test('rules: skips ignored, dormant, stale guest, missing data and already planned', () => {
  const base = { now: MONDAY_NOON, tz: 'UTC', days: [1], hasData: true, useFirst: 2, upcoming3: 0 };
  const last = MONDAY_NOON - 2 * DAY;
  assert.equal(decidePush({ ...base, sent: [last], ignored: 1, lastOpen: last - DAY }).send, false, 'two ignored reminders');
  assert.equal(decidePush({ ...base, sent: [last], ignored: 1, lastOpen: last + DAY }).send, true, 'opened after the last reminder');
  assert.equal(decidePush({ ...base, sent: [], ignored: 2, lastOpen: MONDAY_NOON - DAY }).send, true, 'no last reminder to count');
  assert.equal(decidePush({ ...base, lastOpen: MONDAY_NOON - 31 * DAY }).send, false, 'dormant');
  assert.equal(decidePush({ ...base, lastOpen: MONDAY_NOON - 5 * DAY }).send, true, 'recently opened');
  assert.equal(decidePush({ ...base, sent: [last], lastPlan: last + DAY, lastOpen: last - 2 * DAY }).send, false, 'planned after last reminder');
  assert.equal(decidePush({ ...base, hasData: false }).send, false);
  assert.equal(decidePush({ ...base, kitchen: false, useFirst: 4, upcoming3: 0 }).send, false, 'kitchen off has nothing useful');
  assert.equal(decidePush({ ...base, guest: true, summaryAt: MONDAY_NOON - 47 * HOUR }).send, true);
  assert.equal(decidePush({ ...base, guest: true, summaryAt: MONDAY_NOON - 49 * HOUR }).send, false);
});

test('rules and copy: use-first first, real counts, #cooknow route', () => {
  const base = { now: MONDAY_NOON, tz: 'UTC', days: [1], hasData: true };
  const a = decidePush({ ...base, useFirst: 2, upcoming3: 0 });
  assert.equal(a.kind, 'use_first');
  assert.deepEqual(buildReminder('use_first', { n: 1 }), { title: '1 thing to use first', body: 'See what you can cook now.', url: './#cooknow', tag: 'prepd-reminder' });
  assert.equal(buildReminder('use_first', { n: 2 }).title, '2 things to use first');
  const b = decidePush({ ...base, useFirst: 0, upcoming3: 0 });
  assert.equal(b.kind, 'plan');
  assert.match(buildReminder('plan', { upcoming3: 0 }).body, /^No meals planned for the next 3 days/);
  assert.match(buildReminder('plan', { upcoming3: 1 }).body, /^1 meal planned/);
  assert.match(buildReminder('plan', { upcoming3: 2 }).body, /^2 meals planned/);
  assert.equal(buildReminder('plan', { upcoming3: 2 }).url, './#plan');
  assert.equal(buildTestReminder().tag, 'prepd-test');
});

test('push endpoint allowlist accepts only known https push services', () => {
  assert.deepEqual(normalizeSub(SUB), SUB);
  assert.equal(normalizeSub({ ...SUB, endpoint: 'https://evil.example/x' }), null);
  assert.equal(normalizeSub({ ...SUB, endpoint: 'http://fcm.googleapis.com/x' }), null);
  assert.equal(normalizeSub({ ...SUB, endpoint: 'https://fcm.googleapis.com.evil.example/x' }), null);
  assert.equal(normalizeSub({ ...SUB, keys: { p256dh: 'x', auth: 'y' } }), null);
  assert.equal(normalizeSub({ endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/x', keys: SUB.keys }).endpoint.startsWith('https://updates'), true);
});

test('migration copies existing account push rows and adds delete cleanup', async () => {
  const env = freshEnv();
  await env.DB.exec(MIGRATION);
  const now = MONDAY_NOON;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users(id,username,uk,pw,created) VALUES(?,?,?,?,?)').bind('uold', 'old', 'old', 'x', now),
    env.DB.prepare('INSERT INTO push_subs(endpoint,user_id,sub,tz) VALUES(?,?,?,?)').bind(SUB.endpoint, 'uold', JSON.stringify(SUB), 'Europe/London'),
    env.DB.prepare('INSERT INTO push_state(user_id,sent,ignored,counted) VALUES(?,?,?,?)').bind('uold', JSON.stringify([now - DAY]), 1, 2)
  ]);
  await env.DB.exec(MIGRATION); // migration is safe to run again
  const sub = await env.DB.prepare('SELECT * FROM reminder_subs WHERE owner_key = ?').bind('u:uold').first();
  assert.equal(sub.endpoint, SUB.endpoint);
  assert.equal(sub.user_id, 'uold');
  const st = await env.DB.prepare('SELECT * FROM reminder_state WHERE owner_key = ?').bind('u:uold').first();
  assert.equal(st.tz, 'Europe/London');
  assert.equal(st.max_per_week, 3);
  assert.equal(st.ignored, 1);
  assert.equal(st.local_minute, 1080);
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind('uold').run();
  assert.equal(env.DB.rowCount('reminder_subs', 'WHERE owner_key = ?', 'u:uold'), 0);
  assert.equal(env.DB.rowCount('reminder_state', 'WHERE owner_key = ?', 'u:uold'), 0);
});

test('scheduler: account reminder uses live data, sends once and advances schedule', async () => {
  const env = freshEnv();
  await env.DB.exec(MIGRATION);
  const now = MONDAY_DUE;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users(id,username,uk,pw,created) VALUES(?,?,?,?,?)').bind('u1', 'cook', 'cook', 'x', now),
    env.DB.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st) VALUES(?,?,?,?,?,?,?)').bind('u1', 'settings', 'habits', 1, 0, JSON.stringify({ value: { tz: 'UTC', ev: { plan: now - 2 * DAY } } }), 1),
    env.DB.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st) VALUES(?,?,?,?,?,?,?)').bind('u1', 'pantryItems', 'p1', 1, 0, JSON.stringify({ name: 'milk', exp: now + DAY }), 1),
    env.DB.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st) VALUES(?,?,?,?,?,?,?)').bind('u1', 'recipes', 'r1', 1, 0, JSON.stringify({ name: 'Soup' }), 1),
    env.DB.prepare('INSERT INTO reminder_subs(id,owner_key,user_id,guest_hash,endpoint,sub,active,created,updated) VALUES(?,?,?,?,?,?,1,?,?)').bind('s1', 'u:u1', 'u1', null, SUB.endpoint, JSON.stringify(SUB), now, now),
    env.DB.prepare('INSERT INTO reminder_state(owner_key,next_due_at,tz,lang,local_minute,days,max_per_week,sent,created,updated,last_open_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind('u:u1', now, 'UTC', 'en', 1080, JSON.stringify([1]), 3, '[]', now, now, now - DAY)
  ]);
  const sent = [];
  const r = await runReminders(env, { now, send: async (e, sub, payload) => { sent.push(JSON.parse(payload)); return { ok: true, status: 201 }; } });
  assert.equal(r.sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].title, '1 thing to use first');
  assert.equal(sent[0].url, './#cooknow');
  const st = await env.DB.prepare('SELECT * FROM reminder_state WHERE owner_key = ?').bind('u:u1').first();
  assert.equal(st.next_due_at, MONDAY_DUE + 7 * DAY);
  assert.equal(JSON.parse(st.sent).length, 1);
  const r2 = await runReminders(env, { now: now + 60 * 1000, send: async () => { sent.push('unexpected'); return { ok: true }; } });
  assert.equal(r2.checked, 0);
  assert.equal(sent.length, 1);
});

test('scheduler: guest summary plan copy, stale skip and dead endpoint cleanup', async () => {
  const env = freshEnv();
  await env.DB.exec(MIGRATION);
  const now = MONDAY_DUE;
  const guestState = (key, summary, summaryAt, next = now) => ([
    env.DB.prepare('INSERT INTO reminder_subs(id,owner_key,user_id,guest_hash,endpoint,sub,active,created,updated) VALUES(?,?,?,?,?,?,1,?,?)').bind('s-' + key, key, null, 'gh-' + key, 'https://fcm.googleapis.com/fcm/send/' + key, JSON.stringify({ ...SUB, endpoint: 'https://fcm.googleapis.com/fcm/send/' + key }), now, now),
    env.DB.prepare('INSERT INTO reminder_state(owner_key,next_due_at,tz,lang,local_minute,days,max_per_week,sent,ignored,counted,summary,summary_at,last_open_at,created,updated) VALUES(?,?,?,?,?,?,?,?,0,0,?,?,?,?,?)').bind(key, next, 'UTC', 'en', 1080, JSON.stringify([1]), 3, '[]', JSON.stringify(summary), summaryAt, now, now, now)
  ]);
  await env.DB.batch([
    ...guestState('g:a', { useFirst: 0, upcoming3: 1, hasData: true, recipes: true, lastPlanAt: 0 }, now - HOUR),
    ...guestState('g:b', { useFirst: 5, upcoming3: 0, hasData: true, recipes: true, lastPlanAt: 0 }, now - 49 * HOUR),
    ...guestState('g:c', { useFirst: 0, upcoming3: 0, hasData: false, recipes: false, lastPlanAt: 0 }, now - HOUR),
    ...guestState('g:d', { useFirst: 1, upcoming3: 0, hasData: true, recipes: true, lastPlanAt: 0 }, now - HOUR)
  ]);
  const sent = [];
  const r = await runReminders(env, {
    now, limit: 20,
    send: async (e, sub, payload) => {
      const url = JSON.parse(sub).endpoint;
      if (url.endsWith('g:d')) return { ok: false, status: 410, gone: true };
      sent.push(JSON.parse(payload));
      return { ok: true, status: 201 };
    }
  });
  assert.equal(r.sent, 1);
  assert.equal(sent[0].title, 'Plan your week');
  assert.match(sent[0].body, /^1 meal planned for the next 3 days/);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM reminder_state WHERE owner_key = ?').bind('g:b').first()).n, 1, 'stale guest state kept until next open');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM reminder_subs WHERE owner_key = ?').bind('g:d').first()).n, 0, 'gone endpoint removed');
  assert.equal(r.removed, 1);
});

test('API: guest register stores only a token hash and a sanitized summary; update and delete work', async () => {
  const env = freshEnv();
  await env.DB.exec(MIGRATION);
  const reg = await post(env, '/push/guest/register', {
    sub: SUB, tz: 'Europe/Berlin', lang: 'de', localMinute: 1095, days: [1, 4], maxPerWeek: 2,
    summary: { useFirst: 4, upcoming3: 2, hasData: true, recipes: true, lastPlanAt: 123, name: 'private', ingredients: ['secret'], days: [6] }
  }, { ip: '198.51.100.1' });
  assert.equal(reg.status, 200);
  const { token } = await reg.json();
  assert.equal(typeof token, 'string');
  assert.equal(env.DB.rowCount('reminder_state'), 1);
  const st = await env.DB.prepare('SELECT * FROM reminder_state').first();
  assert.equal(st.tz, 'Europe/Berlin');
  assert.equal(st.lang, 'en', 'Stage 1 only supports English');
  assert.equal(st.max_per_week, 2);
  assert.equal(st.local_minute, 1095);
  assert.deepEqual(JSON.parse(st.summary), { useFirst: 4, upcoming3: 2, hasData: true, recipes: true, lastPlanAt: 123 });
  const subRow = await env.DB.prepare('SELECT * FROM reminder_subs').first();
  assert.equal(subRow.guest_hash, hash(token));
  assert.notEqual(subRow.guest_hash, token);
  assert.equal(JSON.stringify(st).includes(token), false);

  const upd = await post(env, '/push/guest/update', { token, summary: { useFirst: 1, upcoming3: 0, hasData: true, recipes: true }, tz: 'UTC', localMinute: 1100 }, { ip: '198.51.100.1' });
  assert.equal(upd.status, 200);
  const st2 = await env.DB.prepare('SELECT * FROM reminder_state').first();
  assert.equal(JSON.parse(st2.summary).useFirst, 1);
  assert.equal(st2.tz, 'UTC');
  assert.equal(st2.local_minute, 1100);
  const bad = await post(env, '/push/guest/update', { token: 'x'.repeat(40), summary: {} }, { ip: '198.51.100.1' });
  assert.equal(bad.status, 401);

  const del = await post(env, '/push/guest/delete', { token }, { ip: '198.51.100.1' });
  assert.equal(del.status, 200);
  assert.equal(env.DB.rowCount('reminder_subs'), 0);
  assert.equal(env.DB.rowCount('reminder_state'), 0);

  const evil = await post(env, '/push/guest/register', { sub: SUB, tz: 'UTC' }, { origin: 'https://evil.example', ip: '198.51.100.2' });
  assert.equal(evil.status, 403);
  const badSub = await post(env, '/push/guest/register', { sub: { ...SUB, endpoint: 'https://evil.example/x' }, tz: 'UTC' }, { ip: '198.51.100.3' });
  assert.equal(badSub.status, 400);
});

test('API: guest and account saves cannot take over an existing guest endpoint without its token', async () => {
  const env = freshEnv();
  await env.DB.exec(MIGRATION);
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/guestguard', keys: SUB.keys };
  const reg = await post(env, '/push/guest/register', { sub, tz: 'UTC', days: [2] }, { ip: '198.51.100.20' });
  assert.equal(reg.status, 200);
  const { token } = await reg.json();
  const before = await env.DB.prepare('SELECT * FROM reminder_subs WHERE endpoint = ?').bind(sub.endpoint).first();
  const summary = { useFirst: 0, upcoming3: 0, hasData: false, recipes: false };
  const noTok = await post(env, '/push/guest/register', { sub, tz: 'UTC', summary }, { ip: '198.51.100.21' });
  assert.equal(noTok.status, 409);
  const badTok = await post(env, '/push/guest/register', { sub, tz: 'UTC', token: 'x'.repeat(43), summary }, { ip: '198.51.100.22' });
  assert.equal(badTok.status, 409);
  const still = await env.DB.prepare('SELECT * FROM reminder_subs WHERE endpoint = ?').bind(sub.endpoint).first();
  assert.equal(still.guest_hash, before.guest_hash);
  const now = Date.now(), sess = 'session-token-0123456789abcdef';
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users(id,username,uk,pw,created) VALUES(?,?,?,?,?)').bind('u5', 'bob', 'bob', 'x', now),
    env.DB.prepare('INSERT INTO sessions(h,user_id,exp) VALUES(?,?,?)').bind(hash(sess), 'u5', now + DAY)
  ]);
  const steal = await post(env, '/push/save', { sub, tz: 'UTC' }, { cookie: sess });
  assert.equal(steal.status, 409);
  assert.equal((await env.DB.prepare('SELECT owner_key FROM reminder_subs WHERE endpoint = ?').bind(sub.endpoint).first()).owner_key.startsWith('g:'), true);
  // The real token can still re-register the device and claim it for an account.
  const again = await post(env, '/push/guest/register', { sub, tz: 'UTC', token, days: [2], summary }, { ip: '198.51.100.23' });
  assert.equal(again.status, 200);
  const { token: rotated } = await again.json();
  const claim = await post(env, '/push/claim', { token: rotated }, { cookie: sess });
  assert.equal(claim.status, 200);
  assert.deepEqual(await claim.json(), { ok: 1, claimed: 1 });
});

test('API: account save, claim guest device and test-send guard', async () => {
  const env = freshEnv();
  await env.DB.exec(MIGRATION);
  const now = Date.now();
  const token = 'session-token-0123456789abcdef';
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users(id,username,uk,pw,created) VALUES(?,?,?,?,?)').bind('u2', 'alice', 'alice', 'x', now),
    env.DB.prepare('INSERT INTO sessions(h,user_id,exp) VALUES(?,?,?)').bind(hash(token), 'u2', now + DAY),
    env.DB.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st) VALUES(?,?,?,?,?,?,?)').bind('u2', 'settings', 'habits', 1, 0, JSON.stringify({ value: { tz: 'UTC', ev: { plan: now - DAY } } }), 1)
  ]);
  const unauth = await post(env, '/push/save', { sub: SUB, tz: 'UTC' });
  assert.equal(unauth.status, 401);
  const save = await post(env, '/push/save', { sub: SUB, tz: 'UTC', days: [1, 3, 5] }, { cookie: token });
  assert.equal(save.status, 200);
  assert.deepEqual(await save.json(), { ok: 1, mode: 'account' });
  const subRow = await env.DB.prepare('SELECT * FROM reminder_subs WHERE owner_key = ?').bind('u:u2').first();
  assert.equal(subRow.user_id, 'u2');
  const st = await env.DB.prepare('SELECT * FROM reminder_state WHERE owner_key = ?').bind('u:u2').first();
  assert.deepEqual(JSON.parse(st.days), [1, 3, 5]);
  assert.equal(st.tz, 'UTC');
  assert.ok(st.next_due_at > now);

  const g = await post(env, '/push/guest/register', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/guestclaim', keys: SUB.keys }, tz: 'UTC', days: [2] }, { ip: '198.51.100.9' });
  const gjson = await g.json();
  const claim = await post(env, '/push/claim', { token: gjson.token }, { cookie: token });
  assert.equal(claim.status, 200);
  assert.deepEqual(await claim.json(), { ok: 1, claimed: 1 });
  const claimed = await env.DB.prepare('SELECT * FROM reminder_subs WHERE endpoint = ?').bind('https://fcm.googleapis.com/fcm/send/guestclaim').first();
  assert.equal(claimed.owner_key, 'u:u2');
  assert.equal(claimed.guest_hash, null);
  assert.equal(env.DB.rowCount('reminder_state', 'WHERE owner_key LIKE ?', 'g:%'), 0);

  const noCfg = createEnv({ DB: env.DB });
  const testNoConfig = await post(noCfg, '/push/test', {}, { cookie: token });
  assert.equal(testNoConfig.status, 503, 'test send reports missing VAPID configuration without network');
  const deleteOne = await post(env, '/push/delete', { endpoint: SUB.endpoint }, { cookie: token });
  assert.equal(deleteOne.status, 200);
  assert.equal(env.DB.rowCount('reminder_subs', 'WHERE endpoint = ?', SUB.endpoint), 0);
});
