import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyTurnstile } from '../worker/turnstile.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('verifyTurnstile fails closed when TURNSTILE_SECRET is not configured', async () => {
  const oldFetch = globalThis.fetch;
  let called = 0;
  globalThis.fetch = async () => { called++; return new Response('{}'); };
  try {
    await assert.rejects(() => verifyTurnstile({}, 'tok', '1.2.3.4'), e => e.s === 503);
    await assert.rejects(() => verifyTurnstile({ TURNSTILE_SECRET: '   ' }, '', '1.2.3.4'), e => e.s === 503);
    assert.equal(called, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test('verifyTurnstile skips verification only with the explicit dev opt-in', async () => {
  const oldFetch = globalThis.fetch;
  let called = 0;
  globalThis.fetch = async () => { called++; return new Response('{}'); };
  try {
    await verifyTurnstile({ TURNSTILE_OPTIONAL: '1' }, '', '1.2.3.4');
    await verifyTurnstile({ TURNSTILE_SECRET: '   ', TURNSTILE_OPTIONAL: '1' }, '', '1.2.3.4');
    assert.equal(called, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test('verifyTurnstile rejects a missing token when a secret is configured', async () => {
  const oldFetch = globalThis.fetch;
  let called = 0;
  globalThis.fetch = async () => { called++; return new Response('{}'); };
  try {
    await assert.rejects(() => verifyTurnstile({ TURNSTILE_SECRET: 'secret' }, '', '1.2.3.4'), e => e.s === 400);
    assert.equal(called, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test('verifyTurnstile posts the token to siteverify and accepts success', async () => {
  const oldFetch = globalThis.fetch;
  let seenUrl = '', seenInit = null;
  globalThis.fetch = async (url, init) => { seenUrl = url; seenInit = init; return new Response(JSON.stringify({ success: true })); };
  try {
    await verifyTurnstile({ TURNSTILE_SECRET: 'test-secret' }, 'tok-123', '203.0.113.9');
    assert.equal(seenUrl, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    assert.equal(seenInit.method, 'POST');
    const body = new URLSearchParams(seenInit.body);
    assert.equal(body.get('secret'), 'test-secret');
    assert.equal(body.get('response'), 'tok-123');
    assert.equal(body.get('remoteip'), '203.0.113.9');
  } finally { globalThis.fetch = oldFetch; }
});

test('verifyTurnstile rejects failed siteverify results and network errors', async () => {
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }));
    await assert.rejects(() => verifyTurnstile({ TURNSTILE_SECRET: 'test-secret' }, 'bad', 'x'), e => e.s === 400);
    globalThis.fetch = async () => { throw new Error('offline'); };
    await assert.rejects(() => verifyTurnstile({ TURNSTILE_SECRET: 'test-secret' }, 'tok', 'x'), e => e.s === 502);
  } finally { globalThis.fetch = oldFetch; }
});

test('worker entry verifies login and signup before delegating to the handlers', () => {
  const entry = read('worker/entry.js');
  assert.match(entry, /new Set\(\['\/auth\/signin', '\/auth\/signup'\]\)/);
  assert.ok(entry.indexOf('await verifyTurnstile(') >= 0);
  assert.ok(entry.indexOf('await verifyTurnstile(') < entry.indexOf('handler.fetch(req, env, ctx)'));
  assert.match(entry, /JSON\.stringify\(\{ error: msg \}\)/);
  const toml = read('worker/wrangler.toml');
  assert.match(toml, /main = "entry\.js"/);
  const idx = read('worker/index.js');
  assert.match(idx, /SELECT id,username,pw FROM users WHERE uk=\?/);
});

test('frontend renders Turnstile and sends its token with auth requests', () => {
  const cfg = read('config.js');
  assert.match(cfg, /export const TURNSTILE_SITE_KEY='(1x00000000000000000000AA|0x[A-Za-z0-9]+)'/);
  const ui = read('turnstile-ui.js');
  assert.match(ui, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit/);
  assert.match(ui, /sitekey: TURNSTILE_SITE_KEY/);
  assert.match(ui, /Complete the bot check first\./);
  assert.match(ui, /\/\\\/auth\\\/\(signin\|signup\)/);
  assert.match(ui, /b\.turnstile = token/);
  assert.match(ui, /stopImmediatePropagation\(\)/);
  assert.match(read('boot.js'), /import\('\.\/turnstile-ui\.js'\)/);
  const s = read('sw.js');
  assert.match(s, /const V='sk-v\d+'/);
  assert.match(s, /'ui\.js','turnstile-ui\.js'/);
});
