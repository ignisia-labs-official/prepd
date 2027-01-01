import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createEnv } from './helpers/localWorker.mjs';

// Imported after localWorker registers the .sql loader hook.
const entry = (await import('../worker/entry.js')).default;

const CHANNELS = ['ig', 'tt', 'rd', 'quora', 'pin', 'bsky', 'x'];
const root = p => fileURLToPath(new URL(`../${p}`, import.meta.url));
const HOST = 'https://go-prepd.vercel.app';

function call(env, path, { method = 'GET', headers = {}, body } = {}) {
  const req = new Request(HOST + path, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined
  });
  return entry.fetch(req, env, {});
}

test('every short channel answers 302 to / and is counted once per GET', async () => {
  const env = createEnv();
  for (const ch of CHANNELS) {
    const r = await call(env, '/short/' + ch);
    assert.equal(r.status, 302, ch);
    assert.equal(r.headers.get('Location'), '/');
    assert.match(r.headers.get('Cache-Control') || '', /no-store/);
  }
  await call(env, '/short/ig');
  const stats = await call(env, '/short/stats');
  assert.equal(stats.status, 200);
  assert.equal(stats.headers.get('Cache-Control'), 'no-store');
  const json = await stats.json();
  assert.equal(json.ok, true);
  assert.equal(json.totals.ig, 2);
  assert.equal(json.today.ig, 2);
  assert.equal(json.last7Days.ig, 2);
  for (const ch of CHANNELS) {
    assert.equal(typeof json.totals[ch], 'number');
    if (ch !== 'ig') assert.equal(json.totals[ch], 1, ch);
  }
});

test('HEAD redirects without counting and unknown channels are rejected', async () => {
  const env = createEnv();
  let r = await call(env, '/short/pin', { method: 'HEAD' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('Location'), '/');
  r = await call(env, '/short/nope');
  assert.equal(r.status, 404);
  const json = await (await call(env, '/short/stats')).json();
  assert.equal(json.totals.pin, 0);
});

test('/short/hit needs the proxy header when PROXY_SECRET is set; stats stay read-only', async () => {
  const env = createEnv({ PROXY_SECRET: 'proxy-secret-for-short-tests' });
  let r = await call(env, '/short/rd');
  assert.equal(r.status, 403);
  r = await call(env, '/short/hit?c=rd', { headers: { 'x-prepd-proxy': 'wrong' } });
  assert.equal(r.status, 403);
  r = await call(env, '/short/hit?c=rd', { headers: { 'x-prepd-proxy': 'proxy-secret-for-short-tests' } });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('Location'), '/');

  const stats = await call(env, '/short/stats');
  assert.equal(stats.status, 200);
  assert.equal((await stats.json()).totals.rd, 1);

  const postStats = await call(env, '/short/stats', { method: 'POST', body: { rd: 999 } });
  assert.equal(postStats.status, 405);
  const postHit = await call(env, '/short/rd', { method: 'POST', headers: { 'x-prepd-proxy': 'proxy-secret-for-short-tests' }, body: { n: 999 } });
  assert.equal(postHit.status, 405);
  const after = await (await call(env, '/short/stats')).json();
  assert.equal(after.totals.rd, 1);
});

test('a counting failure never blocks the redirect', async () => {
  const env = createEnv({ DB: { prepare() { throw new Error('D1 down'); } } });
  const r = await call(env, '/short/quora');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('Location'), '/');
  const stats = await call(env, '/short/stats');
  assert.equal(stats.status, 503);
});

test('vercel config sends the short paths to the worker through the proxy secret', () => {
  const cfg = JSON.parse(readFileSync(root('vercel.json'), 'utf8'));
  const route = cfg.routes.find(r => String(r.src).includes('quora'));
  assert.ok(route, 'short route is missing');
  assert.equal(route.dest, 'https://prepd.ignisialabs.workers.dev/short/$1');
  const hdr = route.transforms.find(t => t.target && t.target.key === 'x-prepd-proxy');
  assert.ok(hdr);
  assert.equal(hdr.args, '$PREPD_PROXY_SECRET');
  assert.deepEqual(hdr.env, ['PREPD_PROXY_SECRET']);

  const re = new RegExp('^' + route.src + '$');
  for (const ch of CHANNELS) assert.ok(re.test('/' + ch), ch + ' must route');
  for (const p of ['/hi', '/zh', '/es', '/ar', '/fr', '/landing', '/cloud/x', '/api/fetch', '/', '/ig/extra']) {
    assert.ok(!re.test(p), p + ' must not route');
  }
  assert.ok(cfg.redirects.every(r => r.permanent === true), 'landing redirects stay permanent');
  assert.equal(cfg.rewrites.length, 1);
  assert.equal(cfg.rewrites[0].destination, '/index');
});
