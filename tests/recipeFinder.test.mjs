import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchText, proxyUrls, unwrap, fold, same, rel, words } from '../recipeFinder.js';

const realFetch = globalThis.fetch;
const withFetch = async (fn, impl) => {
  globalThis.fetch = impl;
  try { return await fn() } finally { globalThis.fetch = realFetch }
};
const ok = body => ({ ok: true, status: 200, text: async () => body });
const bad = (status = 500) => ({ ok: false, status, text: async () => '' });

test('proxy list starts with our proxy and includes several fallbacks besides allorigins', () => {
  const urls = proxyUrls('https://example.com/recipe');
  assert.match(urls[0], /^\/api\/fetch\?url=/);
  assert.match(urls[1], /api\.allorigins\.win\/raw\?url=/);
  assert.match(urls[2], /api\.allorigins\.win\/get\?url=/);
  assert.ok(urls.length >= 5);
  const hosts = urls.join(' ');
  assert.ok(!hosts.includes('allorigins.win') || urls.filter(u => u.includes('allorigins.win')).length === 2);
  for (const u of urls) assert.ok(u.includes(encodeURIComponent('https://example.com/recipe')));
});

test('unwrap extracts allorigins JSON contents and rejects error envelopes', () => {
  assert.equal(unwrap(JSON.stringify({ contents: '<html>ok</html>', status: { http_code: 200 } })), '<html>ok</html>');
  assert.equal(unwrap(JSON.stringify({ contents: null, status: { http_code: 404 } })), '');
  assert.equal(unwrap('{"contents":"{\\"a\\":1}"}'), '{"a":1}');
  assert.equal(unwrap('<html>plain</html>'), '<html>plain</html>');
  assert.equal(unwrap(null), '');
});

test('fetchText uses our proxy when it works and aborts the rest', async () => {
  const called = [];
  await withFetch(async () => {
    const text = await fetchText('https://site.test/a', 500, 50);
    assert.equal(text, '<html>recipe</html>');
  }, async u => { called.push(u); return u.startsWith('/api/fetch') ? ok('<html>recipe</html>') : bad(503) });
  assert.ok(called.length <= 2, 'only the fast proxies should start');
  assert.ok(called[0].startsWith('/api/fetch'));
});

test('fetchText falls through to allorigins raw when the first proxy refuses', async () => {
  const called = [];
  const text = await withFetch(() => fetchText('https://example.org/r', 500, 30), async u => {
    called.push(u);
    if (u.startsWith('/api/fetch')) return bad(403);
    if (u.includes('allorigins.win/raw')) return ok('<html>raw fallback</html>');
    return bad(500);
  });
  assert.equal(text, '<html>raw fallback</html>');
  assert.ok(called.some(u => u.includes('allorigins.win/raw')));
});

test('fetchText hops to backup relays when both first proxies fail', async () => {
  const called = [];
  const text = await withFetch(() => fetchText('https://example.org/r', 800, 20), async u => {
    called.push(u);
    if (u.includes('allorigins') || u.startsWith('/api/fetch')) return bad(429);
    if (u.includes('codetabs')) return ok(JSON.stringify({ contents: '<html>json fallback</html>' }));
    return bad(502);
  });
  assert.equal(text, '<html>json fallback</html>');
  assert.ok(called.some(u => u.includes('api.codetabs.com')));
});

test('fetchText throws a friendly error when every route fails, and handles empty bodies', async () => {
  await withFetch(() => assert.rejects(fetchText('https://example.org/r', 500, 10), /Could not download/), async () => bad(500));
  await withFetch(() => assert.rejects(fetchText('https://example.org/r', 500, 10), /Could not download/), async u => u.includes('allorigins.win/get') ? { ok: true, status: 200, text: async () => '{"contents":null,"status":{"http_code":404}}' } : bad(500));
});

test('word folding, fuzzy matching and relevance still work for search ranking', () => {
  assert.deepEqual(words('Easy Chicken Biryani Recipe'), ['chicken', 'biryani']);
  assert.equal(fold('biryani'), 'biryan');
  assert.ok(same('biryani', 'biriyani'));
  assert.ok(same('bhindi', 'bindi'));
  assert.equal(same('paneer', 'pasta'), false);
  assert.ok(rel('chicken biryani', 'Chicken Biryani Recipe'));
  assert.equal(rel('chicken biryani', 'Chocolate Cake'), false);
  assert.ok(rel('dal makhani', 'Dal Makhani (Creamy Black Lentils)'));
});
