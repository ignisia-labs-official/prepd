import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createEnv, BASE_SCHEMA } from './helpers/localWorker.mjs';

// Imported after localWorker registers the .sql loader hook.
const entry = (await import('../worker/entry.js')).default;
const WEB = 'https://go-prepd.vercel.app';
const API = 'https://prepd.ameeksinghv.workers.dev';
const SECRET = 'proxy-secret-for-audit-tests';

const sha = async s => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)));
  let b = '';
  for (const x of new Uint8Array(d)) b += String.fromCharCode(x);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Drives the Worker entry the same way production does (entry.js wraps index.js).
function call(env, path, { method = 'POST', headers = {}, body } = {}) {
  const h = { Origin: WEB, 'CF-Connecting-IP': '203.0.113.10', ...headers };
  if (method === 'POST') h['Content-Type'] = 'application/json';
  const req = new Request(API + path, { method, headers: h, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined });
  return entry.fetch(req, env, {});
}

// A1: /push/* API buckets must use the visitor IP forwarded by the Vercel proxy, not the
// shared Vercel egress address that Cloudflare sees as CF-Connecting-IP.
test('A1: reminder API rate limits key on the proxy-aware visitor IP and responses carry security headers', async () => {
  const keys = [];
  const env = createEnv({ PROXY_SECRET: SECRET, RL_API: { limit: async ({ key }) => { keys.push(key); return { success: true } } } });
  const res = await call(env, '/push/save', {
    headers: { 'x-prepd-proxy': SECRET, 'x-real-ip': '198.51.100.20', 'CF-Connecting-IP': '203.0.113.99' },
    body: {}
  });
  assert.equal(res.status, 401);
  const want = 'rapi:' + (await sha('198.51.100.20')).slice(0, 20);
  const wrong = 'rapi:' + (await sha('203.0.113.99')).slice(0, 20);
  assert.ok(keys.includes(want), 'visitor bucket expected, got ' + keys.join(','));
  assert.equal(keys.includes(wrong), false, 'must not key on the shared egress IP');
  // A5: reminder JSON responses carry the same hardening headers as the main handler.
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(res.headers.get('Cache-Control') || '', /no-store/);
});

test('A1: guest reminder registration buckets separate visitors behind one Vercel egress IP', async () => {
  const env = createEnv({ PROXY_SECRET: SECRET });
  const h = ip => ({ 'x-prepd-proxy': SECRET, 'x-real-ip': ip, 'CF-Connecting-IP': '203.0.113.99' });
  let res;
  for (let i = 0; i < 20; i++) {
    res = await call(env, '/push/guest/register', { headers: h('198.51.100.30'), body: {} });
    assert.equal(res.status, 400, 'invalid sub is rejected but still counted: ' + i);
  }
  res = await call(env, '/push/guest/register', { headers: h('198.51.100.30'), body: {} });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '60');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  // Another visitor behind the same egress IP is not locked out by the first visitor's bucket.
  res = await call(env, '/push/guest/register', { headers: h('198.51.100.31'), body: {} });
  assert.equal(res.status, 400);
});

// A5: entry.js fail() responses (Turnstile / body-size / proxy errors) carry nosniff and no-referrer.
test('A5: entry fail() responses carry nosniff, no-referrer and no-store headers', async () => {
  const env = createEnv();
  const req = new Request(API + '/auth/signin', {
    method: 'POST',
    headers: { Origin: WEB, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5', 'Content-Length': '70000' },
    body: '{}'
  });
  const res = await entry.fetch(req, env, {});
  assert.equal(res.status, 413);
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(res.headers.get('Cache-Control') || '', /no-store/);
  assert.deepEqual(await res.json(), { error: 'Too large' });
});

// F3 + A3: /reviews/public and /short/stats share the per-visitor API budget (RL_API binding).
test('F3/A3: public reviews and short stats use the per-visitor API rate limit', async () => {
  const seen = [];
  const env = createEnv({ RL_API: { limit: async ({ key }) => { seen.push(key); return { success: !key.endsWith('198.51.100.9') } } } });
  const blocked = { 'CF-Connecting-IP': '198.51.100.9' };
  const free = { 'CF-Connecting-IP': '198.51.100.10' };

  let res = await call(env, '/reviews/public', { method: 'GET', headers: blocked });
  assert.equal(res.status, 429);
  assert.match(res.headers.get('Cache-Control') || '', /no-store/);
  assert.equal(res.headers.get('Retry-After'), '60');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match((await res.json()).error, /Too many requests/);
  assert.ok(seen.includes('api:198.51.100.9'), 'visitor bucket expected, got ' + seen.join(','));

  res = await call(env, '/reviews/public?limit=2', { method: 'GET', headers: free });
  assert.equal(res.status, 200);
  const feed = await res.json();
  assert.deepEqual(feed.reviews, []);
  assert.equal(feed.total, 0);

  res = await call(env, '/short/stats', { method: 'GET', headers: blocked });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '60');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.ok(!('totals' in await res.json()), 'no counts leak on 429');

  res = await call(env, '/short/stats', { method: 'GET', headers: free });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
});

// The in-memory fallback used when the RL_API binding is missing also caps the public routes.
test('F3/A3: without an RL_API binding the public review feed still stops after 300 requests a minute', async () => {
  const env = createEnv();
  const h = { 'CF-Connecting-IP': '203.0.113.77' };
  let limitedAt = -1;
  for (let i = 1; i <= 320; i++) {
    const res = await call(env, '/reviews/public', { method: 'GET', headers: h });
    if (res.status === 429) { limitedAt = i; break }
    assert.equal(res.status, 200);
  }
  assert.ok(limitedAt > 0 && limitedAt <= 301, 'requests allowed before limit: ' + limitedAt);
  // A different visitor still gets the feed.
  const res = await call(env, '/reviews/public', { method: 'GET', headers: { 'CF-Connecting-IP': '203.0.113.78' } });
  assert.equal(res.status, 200);
});

// F3/F2: the new SQL files are additive, idempotent, and the indexes match the real queries.
test('F3/F2: hardening and base schema SQL are additive, idempotent and cover the query predicates', () => {
  const strip = s => s.replace(/--[^\n]*/g, '');
  const hard = read('handoff/audit-hardening.sql'), base = read('handoff/base-schema.sql');
  for (const [name, txt] of [['audit-hardening.sql', hard], ['base-schema.sql', base]]) {
    const code = strip(txt);
    assert.equal(/\b(DROP|TRUNCATE|DELETE|UPDATE|INSERT|ALTER|VACUUM|REPLACE)\b/i.test(code), false, name + ' must not change or delete data');
    assert.match(code, /CREATE (TABLE|UNIQUE INDEX|INDEX) IF NOT EXISTS/i, name);
  }
  for (const idx of ['idx_sessions_user_exp', 'idx_rl_w', 'idx_user_feedback_reviews', 'idx_sync_rows_user_st']) {
    assert.ok(hard.includes('CREATE INDEX IF NOT EXISTS ' + idx), idx);
  }
  // Both files run twice on an empty database without error (safe to re-run on the live D1).
  const db = new DatabaseSync(':memory:');
  for (let i = 0; i < 2; i++) { db.exec(base); db.exec(hard); }
  // Base schema mirrors every base table the local Worker harness creates.
  const names = s => [...s.matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+(\w+)/gi)].map(m => m[1]).sort();
  assert.deepEqual(names(strip(base)), names(BASE_SCHEMA));
  // The planner uses the new indexes for the actual predicates in the Worker.
  const plan = sql => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map(r => String(r.detail)).join(' | ');
  assert.match(plan("SELECT f.rating FROM user_feedback f JOIN users u ON u.id=f.user_id WHERE f.action='submitted' ORDER BY f.asked_at DESC, f.user_id ASC LIMIT 6 OFFSET 0"), /idx_user_feedback_reviews/);
  assert.match(plan("SELECT h FROM sessions WHERE user_id='u1' ORDER BY exp DESC"), /idx_sessions_user_exp/);
  assert.match(plan('SELECT k FROM rl WHERE w < 5'), /idx_rl_w/);
  assert.match(plan("SELECT id FROM sync_rows WHERE user_id='u1' AND st>1"), /idx_sync_rows_user_st/);
});
