import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createEnv } from './helpers/localWorker.mjs';
// Imported after localWorker registers the .sql loader hook.
const { runReminders } = await import('../worker/reminders.js');
import { dateKey, addDaysKey } from '../reminders.mjs';
import { createHash } from 'node:crypto';
const { default: entry } = await import('../worker/entry.js');

const DAY = 86400000, HOUR = 3600000;
const MIGRATION = readFileSync(new URL('../handoff/reminders-worker.sql', import.meta.url), 'utf8');
const VAPID = { VAPID_PUBLIC_KEY: 'BTestPublicKey', VAPID_PRIVATE_KEY: 'test-private-key', VAPID_SUBJECT: 'https://go-prepd.vercel.app' };
const WEB = 'https://go-prepd.vercel.app';
const root = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/s2', keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(16) } };

// Monday 5 Jan 2026 12:00 UTC.
const NOW = Date.UTC(2026, 0, 5, 12, 0, 0);

function post(env, path, body, { cookie = '' } = {}) {
  const headers = { 'Content-Type': 'application/json', Origin: WEB, 'CF-Connecting-IP': '203.0.113.30' };
  if (cookie) headers.Cookie = 'prepd_sess=' + cookie;
  const req = new Request('https://prepd.ameeksinghv.workers.dev' + path, { method: 'POST', headers, body: JSON.stringify(body) });
  return entry.fetch(req, env, {});
}

test('Stage 2: Vercel cron is gone, Worker cron trigger is on, old D1 tables stay', () => {
  assert.equal(existsSync(new URL('../api/remind.js', import.meta.url)), false, 'api/remind.js is deleted');
  const vercel = JSON.parse(root('vercel.json'));
  assert.equal('crons' in vercel, false);
  assert.equal(JSON.stringify(vercel).includes('/api/remind'), false);
  const toml = root('worker/wrangler.toml');
  assert.match(toml, /^\[triggers\]\s*\n\s*crons\s*=\s*\["\*\/5 \* \* \* \*"\]/m);
  assert.equal(toml.includes('# [triggers]'), false);
  assert.equal(toml.includes('# crons ='), false);
  const sql = root('handoff/reminders-worker.sql');
  assert.equal(/DROP\s+TABLE/i.test(sql), false, 'no DROP TABLE in the handoff migration');
  assert.equal(/DROP\s+TABLE/i.test(sql.replace(/--[^\n]*/g, '')), false);
  // Old tables are still cleaned up on account delete.
  assert.match(root('worker/index.js'), /'push_subs','push_state'/);
});

test('Stage 2: only the Settings toggle asks for notification permission', () => {
  const app = root('app.js');
  assert.equal(app.includes('Notification.requestPermission'), false, 'app.js no longer asks directly');
  assert.equal(app.includes('askNotif'), false, 'old post-meal and timer prompts are removed');
  const push = root('push.js');
  assert.equal((push.match(/Notification\.requestPermission/g) || []).length, 1, 'push.js asks once, from enable()');
  assert.match(app, /id="pushtg"/);
  assert.match(app, /id="remtime"/);
  assert.match(app, /push\.enable\(\)/);
  assert.match(app, /push\.disable\(\)/);
  assert.match(app, /push\.setTime\(/);
  assert.match(app, /push\.sync\(/);
  assert.match(app, /push\.claim\(/);
});

test('Stage 2: push client routes for guests and accounts', () => {
  const push = root('push.js');
  for (const s of ["'/push/guest/register'", "'/push/guest/update'", "'/push/guest/delete'"]) assert.ok(push.includes(s), s);
  assert.match(push, /cloud\.savePushSub\(/);
  assert.match(push, /cloud\.deletePushSub\(/);
  assert.match(push, /cloud\.claimPush\(/);
  // Guest summary carries counts and timestamps only, never names or recipe text.
  const sum = push.slice(push.indexOf('export async function summary'));
  for (const s of ['useFirst', 'upcoming3', 'hasData', 'recipes', 'lastPlanAt']) assert.ok(sum.includes(s), s);
  assert.equal(/name|ingredient|steps|title/i.test(sum.split('return')[1].split('}')[0].replace(/useFirst|upcoming3|hasData|recipes|lastPlanAt|lastPlan/g, '')), false);
  // Re-arm only while signed in or when a guest token exists.
  assert.match(push, /signedIn\(\)\|\|ls\(TOKEN_KEY\)/);
  assert.match(push, /prepd_push_token/);
});

test('Stage 2: #cooknow opens the Cook now sheet for every language', () => {
  const app = root('app.js');
  assert.match(app, /k === 'cooknow'[\s\S]{0,120}cookNowSheet\(\)/);
  const files = readdirSync(new URL('../lang/', import.meta.url)).filter(f => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['ar.json', 'en.json', 'es.json', 'fr.json', 'hi.json', 'zh.json']);
  const en = JSON.parse(root('lang/en.json')).ui;
  const keys = Object.keys(en);
  for (const f of files) {
    const ui = JSON.parse(root('lang/' + f)).ui;
    assert.deepEqual(Object.keys(ui), keys, f + ' keys match');
    for (const k of ['Reminder time', 'Up to three times a week, on your usual days. Skipped if you already planned.', 'Language follows your app language.', 'Reminders on', 'Reminders off', 'Reminder time saved', 'Notifications are blocked in your browser settings.', 'Notifications aren’t available here. On iPhone, add Prepd to your Home Screen first.', 'Pick a valid time.']) {
      assert.equal(typeof ui[k], 'string', f + ' ' + k);
      assert.ok(ui[k].trim().length > 0, f + ' ' + k);
    }
  }
  for (const l of ['zh', 'hi', 'es', 'ar', 'fr']) {
    const ui = JSON.parse(root('lang/' + l + '.json')).ui;
    for (const k of ['Reminder time', 'Reminders on', 'Reminders off']) assert.notEqual(ui[k], k, l + ' translates ' + k);
  }
});

test('Stage 2: account reminders read real sync row shapes (expiry date, logged meals, settings)', async () => {
  const env = createEnv({ ...VAPID });
  await env.DB.exec(MIGRATION);
  const today = dateKey(NOW, 'UTC');
  const row = (t, id, v) => env.DB.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st) VALUES(?,?,?,?,?,?,?)').bind('u9', t, id, 1, 0, JSON.stringify(v), 1);
  const sess = 'session-token-0123456789abcdef';
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users(id,username,uk,pw,created) VALUES(?,?,?,?,?)').bind('u9', 'real', 'real', 'x', NOW),
    env.DB.prepare('INSERT INTO sessions(h,user_id,exp) VALUES(?,?,?)').bind(createHash('sha256').update(sess).digest('base64url'), 'u9', Date.now() + DAY),
    row('settings', 'habits', { key: 'habits', value: { tz: 'UTC', ev: { plan: NOW - 2 * DAY } } }),
    row('settings', 'features', { key: 'features', value: { kitchen: false } }),
    row('pantryItems', 'p1', { name: 'milk', qty: 1, unit: 'l', expiry: addDaysKey(today, 2) }),
    row('pantryItems', 'p2', { name: 'rice', qty: 5, unit: 'kg', expiry: addDaysKey(today, 30) }),
    row('mealPlans', 'm1', { date: addDaysKey(today, 1), slot: 'dinner', recipeId: 'r1', logged: 0 }),
    row('recipes', 'r1', { name: 'Soup', ingredients: [] })
  ]);
  const save = await post(env, '/push/save', { sub: SUB, tz: 'UTC', days: [1] }, { cookie: sess });
  assert.equal(save.status, 200);
  await env.DB.prepare("UPDATE reminder_state SET next_due_at=?, last_open_at=? WHERE owner_key='u:u9'").bind(NOW, NOW).run();
  const sent = [];
  // Kitchen off: pantry-driven use-first reminders are not sent.
  const off = await runReminders(env, { now: NOW, limit: 20, send: async (e, sub, payload) => { sent.push(JSON.parse(payload)); return { ok: true, status: 201 }; } });
  assert.equal(off.sent, 0);
  // Kitchen on: expiry date inside 3 days counts as use-first even with a planned meal.
  await env.DB.prepare("UPDATE sync_rows SET data=? WHERE user_id='u9' AND t='settings' AND id='features'").bind(JSON.stringify({ key: 'features', value: { kitchen: true } })).run();
  await env.DB.prepare("UPDATE reminder_state SET next_due_at=? WHERE owner_key='u:u9'").bind(NOW).run();
  const on = await runReminders(env, { now: NOW + 5 * 60000, limit: 20, send: async (e, sub, payload) => { sent.push(JSON.parse(payload)); return { ok: true, status: 201 }; } });
  assert.equal(on.sent, 1);
  assert.equal(sent[0].title, '1 thing to use first');
  assert.equal(sent[0].url, './#cooknow');
});

test('Stage 2: account reminders read shared rows stored under the family id', async () => {
  const env = createEnv({ ...VAPID });
  await env.DB.exec(MIGRATION);
  const now = NOW, today = dateKey(now, 'UTC');
  const sess = 'session-token-0123456789abcdef';
  const row = (uid, t, id, v, st = 1) => env.DB.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st) VALUES(?,?,?,?,?,?,?)').bind(uid, t, id, 1, 0, JSON.stringify(v), st);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users(id,username,uk,pw,created) VALUES(?,?,?,?,?)').bind('u10', 'famuser', 'famuser', 'x', now),
    env.DB.prepare('INSERT INTO sessions(h,user_id,exp) VALUES(?,?,?)').bind(createHash('sha256').update(sess).digest('base64url'), 'u10', Date.now() + DAY),
    env.DB.prepare('INSERT INTO families(id,name,owner_id,created) VALUES(?,?,?,?)').bind('f10', 'Home', 'u10', now),
    env.DB.prepare('INSERT INTO family_members(family_id,user_id,role,joined) VALUES(?,?,?,?)').bind('f10', 'u10', 'owner', now),
    row('u10', 'settings', 'habits', { value: { tz: 'UTC', ev: { plan: [now - 5 * DAY, now - 2 * DAY], grocery: [now - 60000] } } }),
    row('f10', 'pantryItems', 'p1', { name: 'milk', qty: 1, unit: 'l', expiry: addDaysKey(today, 1) }),
    row('f10', 'mealPlans', 'm1', { date: addDaysKey(today, 1), slot: 'dinner', recipeId: 'r1', logged: 0 }),
    row('f10', 'recipes', 'r1', { name: 'Soup', ingredients: [] })
  ]);
  const save = await post(env, '/push/save', { sub: SUB, tz: 'UTC', days: [1] }, { cookie: sess });
  assert.equal(save.status, 200);
  await env.DB.prepare("UPDATE reminder_state SET next_due_at=?, last_open_at=? WHERE owner_key='u:u10'").bind(now, now).run();
  const sent = [];
  const r = await runReminders(env, { now, limit: 20, send: async (e, sub, payload) => { sent.push(JSON.parse(payload)); return { ok: true, status: 201 }; } });
  assert.equal(r.sent, 1);
  assert.equal(sent[0].title, '1 thing to use first');
  assert.equal(sent[0].url, './#cooknow');
});

test('Stage 2: guest summary refresh drives the 48-hour skip', async () => {
  const env = createEnv({ ...VAPID });
  await env.DB.exec(MIGRATION);
  const reg = await post(env, '/push/guest/register', { sub: SUB, tz: 'UTC', lang: 'fr', localMinute: 1080, summary: { useFirst: 1, upcoming3: 0, hasData: true, recipes: true, lastPlanAt: NOW - DAY } });
  assert.equal(reg.status, 200);
  const { token } = await reg.json();
  const gh = createHash('sha256').update(token).digest('base64url');
  const subRow = await env.DB.prepare('SELECT owner_key FROM reminder_subs WHERE guest_hash = ?').bind(gh).first();
  assert.ok(subRow && subRow.owner_key.startsWith('g:'));
  const aid = subRow.owner_key;
  await env.DB.prepare('UPDATE reminder_state SET next_due_at=?, last_open_at=?, summary_at=?, days=? WHERE owner_key=?').bind(NOW, NOW, NOW, '[1]', aid).run();
  // A fresh summary at the due slot sends.
  let sent = 0;
  const r1 = await runReminders(env, { now: NOW, limit: 20, send: async () => { sent++; return { ok: true, status: 201 }; } });
  assert.equal(r1.sent, 1);
  // Refresh keeps the same token and updates the summary time so the reminder can fire next week.
  const upd = await post(env, '/push/guest/update', { token, tz: 'UTC', lang: 'fr', localMinute: 1080, summary: { useFirst: 0, upcoming3: 0, hasData: true, recipes: true, lastPlanAt: NOW } });
  assert.equal(upd.status, 200);
  const st = await env.DB.prepare('SELECT * FROM reminder_state WHERE owner_key = ?').bind(aid).first();
  assert.ok(st && st.summary_at >= NOW);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM reminder_subs WHERE guest_hash IS NOT NULL').first()).n, 1);
  // Delete removes both rows.
  const del = await post(env, '/push/guest/delete', { token });
  assert.equal(del.status, 200);
  assert.equal(env.DB.rowCount('reminder_subs'), 0);
  assert.equal(env.DB.rowCount('reminder_state'), 0);
});
