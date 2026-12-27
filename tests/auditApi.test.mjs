import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fetchHandler from '../api/fetch.js';
import unitsHandler from '../api/units.js';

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

test('Vercel cron for reminders is removed with the Worker cron taking over', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal('crons' in vercel, false);
  assert.equal(JSON.stringify(vercel).includes('/api/remind'), false);
});
