import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import webpush from 'web-push';
import fetchHandler from '../api/fetch.js';
import unitsHandler from '../api/units.js';
import remindHandler from '../api/remind.js';

function makeRes() {
  return {
    statusCode: 200, headers: {}, body: undefined, jsonBody: undefined,
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; return this; },
    json(obj) { this.jsonBody = obj; return this; },
    send(text) { this.body = text; return this; }
  };
}
async function withFetch(mock, fn) {
  const old = globalThis.fetch;
  globalThis.fetch = mock;
  try { return await fn(); } finally { globalThis.fetch = old; }
}

test('api/fetch rejects bad URLs and non-allowlisted hosts without fetching', async () => {
  let calls = 0;
  await withFetch(async () => { calls++; return new Response('x'); }, async () => {
    let res = makeRes();
    await fetchHandler({ query: { url: 'not a url' }, headers: { 'x-real-ip': '198.51.100.201' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(calls, 0);
    res = makeRes();
    await fetchHandler({ query: { url: 'https://evil.example/recipe' }, headers: { 'x-real-ip': '198.51.100.202' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(calls, 0);
    assert.equal(res.headers['cache-control'], 'no-store');
  });
});

test('api/fetch handles a response with no body', async () => {
  await withFetch(async () => new Response(null, { status: 204, headers: { 'content-type': 'text/html' } }), async () => {
    const res = makeRes();
    await fetchHandler({ query: { url: 'https://budgetbytes.com/no-body' }, headers: { 'x-real-ip': '198.51.100.203' } }, res);
    assert.equal(res.statusCode, 204);
    assert.equal(res.body, '');
    assert.equal(res.headers['cache-control'], 's-maxage=3600');
  });
});

test('api/fetch truncates bodies to exactly 2,000,000 bytes and stops caching truncated replies', async () => {
  const big = 'a'.repeat(2_000_005);
  await withFetch(async () => new Response(big, { status: 200, headers: { 'content-type': 'text/html' } }), async () => {
    const res = makeRes();
    await fetchHandler({ query: { url: 'https://budgetbytes.com/big' }, headers: { 'x-real-ip': '198.51.100.204' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.length, 2_000_000);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  });
  const exact = 'b'.repeat(2_000_000);
  await withFetch(async () => new Response(exact, { status: 200, headers: { 'content-type': 'application/json' } }), async () => {
    const res = makeRes();
    await fetchHandler({ query: { url: 'https://budgetbytes.com/exact' }, headers: { 'x-real-ip': '198.51.100.205' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.length, 2_000_000);
    assert.equal(res.headers['cache-control'], 's-maxage=3600');
    assert.match(res.headers['content-type'], /application\/json/);
  });
  const utf8 = 'é'.repeat(1_000_002); // 2,000,004 bytes
  await withFetch(async () => new Response(utf8, { status: 200, headers: { 'content-type': 'text/plain' } }), async () => {
    const res = makeRes();
    await fetchHandler({ query: { url: 'https://budgetbytes.com/utf8' }, headers: { 'x-real-ip': '198.51.100.206' } }, res);
    assert.equal(Buffer.byteLength(res.body, 'utf8'), 2_000_000, 'cap is measured in bytes');
    assert.equal(res.body.length, 1_000_000);
    assert.equal(res.headers['cache-control'], 'no-store');
  });
});

test('api/units validates input and reports missing configuration', async () => {
  const saved = process.env.USDA_API_KEY;
  const oldErr = console.error;
  console.error = () => { };
  delete process.env.USDA_API_KEY;
  try {
    let res = makeRes();
    await unitsHandler({ query: {}, headers: { 'x-real-ip': '198.51.100.210' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.jsonBody.error, 'Missing name');
    res = makeRes();
    await unitsHandler({ query: { name: 'flour' }, headers: { 'x-real-ip': '198.51.100.211' } }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['cache-control'], 'no-store');
  } finally {
    console.error = oldErr;
    if (saved === undefined) delete process.env.USDA_API_KEY; else process.env.USDA_API_KEY = saved;
  }
});

test('api/units keeps USDA failures retryable and returns data on success', async () => {
  const saved = process.env.USDA_API_KEY;
  process.env.USDA_API_KEY = 'test-key';
  try {
    await withFetch(async () => { throw new Error('offline'); }, async () => {
      const res = makeRes();
      await unitsHandler({ query: { name: 'flour' }, headers: { 'x-real-ip': '198.51.100.212' } }, res);
      assert.equal(res.statusCode, 502, 'an upstream outage is not a permanent not-found');
      assert.equal(res.headers['cache-control'], 'no-store');
      assert.equal(res.jsonBody.found, undefined);
    });
    await withFetch(async () => new Response('bad gateway', { status: 503 }), async () => {
      const res = makeRes();
      await unitsHandler({ query: { name: 'flour' }, headers: { 'x-real-ip': '198.51.100.213' } }, res);
      assert.equal(res.statusCode, 502);
    });
    const calls = [];
    await withFetch(async url => {
      calls.push(String(url));
      if (String(url).includes('/foods/search')) {
        return new Response(JSON.stringify({ foods: [{ fdcId: 7, description: 'Flour, wheat, all-purpose' }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ foodPortions: [{ gramWeight: 120, amount: 1, modifier: 'cup', measureUnit: { name: 'cup' } }] }), { status: 200 });
    }, async () => {
      const res = makeRes();
      await unitsHandler({ query: { name: 'flour' }, headers: { 'x-real-ip': '198.51.100.214' } }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.jsonBody.found, true);
      assert.equal(res.jsonBody.d, 0.5);
      assert.match(res.headers['cache-control'], /s-maxage=86400/);
      assert.equal(calls.length, 2);
    });
  } finally {
    if (saved === undefined) delete process.env.USDA_API_KEY; else process.env.USDA_API_KEY = saved;
  }
});

const ENV_KEYS = ['CRON_SECRET', 'CF_ACCOUNT_ID', 'CF_D1_ID', 'CF_API_TOKEN', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
function saveEnv() {
  const saved = {};
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  return saved;
}
function restoreEnv(saved) {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
}

test('api/remind rejects missing authorization and incomplete configuration', async () => {
  const saved = saveEnv();
  for (const k of ENV_KEYS) delete process.env[k];
  const oldErr = console.error;
  console.error = () => { };
  try {
    let res = makeRes();
    await remindHandler({ headers: {}, query: {} }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.jsonBody.error, 'Unauthorized');
    process.env.CRON_SECRET = 'test-cron';
    res = makeRes();
    await remindHandler({ headers: { authorization: 'Bearer wrong' }, query: {} }, res);
    assert.equal(res.statusCode, 401);
    res = makeRes();
    await remindHandler({ headers: { authorization: 'Bearer test-cron' }, query: {} }, res);
    assert.equal(res.statusCode, 500);
    assert.match(res.jsonBody.error, /not configured/i);
  } finally {
    console.error = oldErr;
    restoreEnv(saved);
  }
});

test('api/remind sends a timeout signal with D1 queries and skips cleanup writes on a dry run', async () => {
  const saved = saveEnv();
  const oldErr = console.error;
  console.error = () => { };
  const keys = webpush.generateVAPIDKeys();
  const calls = [];
  try {
    Object.assign(process.env, {
      CRON_SECRET: 'test-cron', CF_ACCOUNT_ID: 'acc1', CF_D1_ID: 'd1-id', CF_API_TOKEN: 'tok',
      VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:test@example.com'
    });
    await withFetch(async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ success: true, result: [{ results: [] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }, async () => {
      const res = makeRes();
      await remindHandler({ headers: { authorization: 'Bearer test-cron' }, query: { dry: '1' } }, res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.jsonBody, { users: 0, sent: 0 });
    });
    assert.equal(calls.length, 1, 'dry run must not send cleanup writes');
    const c = calls[0];
    assert.match(c.url, /\/accounts\/acc1\/d1\/database\/d1-id\/query$/);
    assert.ok(c.init.signal instanceof AbortSignal, 'D1 request carries an abort signal');
    assert.equal(c.init.signal.aborted, false);
    assert.equal(c.init.headers.Authorization, 'Bearer tok');
    assert.match(JSON.parse(c.init.body).sql, /SELECT endpoint,user_id,sub,tz FROM push_subs/);
    const src = readFileSync(new URL('../api/remind.js', import.meta.url), 'utf8');
    assert.match(src, /AbortSignal\.timeout\(10000\)/);
  } finally {
    console.error = oldErr;
    restoreEnv(saved);
  }
});
