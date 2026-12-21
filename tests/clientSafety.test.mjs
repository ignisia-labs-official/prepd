import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const makeStorage = () => {
  const store = new Map();
  return {
    getItem: k => (store.has(String(k)) ? store.get(String(k)) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: k => { store.delete(String(k)); },
    key: i => [...store.keys()][i] ?? null,
    get length() { return store.size; },
    clear: () => store.clear()
  };
};
const restoreGlobal = (key, had, value) => {
  if (had) globalThis[key] = value;
  else { try { delete globalThis[key]; } catch { globalThis[key] = undefined; } }
};

test('i18n code-like text is skipped and dynamic cache cleanup removes saved translations', async () => {
  const storage = makeStorage();
  const hadLS = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const oldLS = globalThis.localStorage;
  globalThis.localStorage = storage;
  try {
    storage.setItem('prepd_dyn_fr', '{"ok":"Bonjour"}');
    const i18n = await import('../i18n.js?client-safety=1');
    assert.equal(i18n.isCodeLike('ABCDE-FGHJK'), true);
    assert.equal(i18n.isCodeLike('10 codes:\nABCDE-FGHJK\nLMNPQ-RSTUV'), true);
    assert.equal(i18n.isCodeLike('https://go-prepd.vercel.app/?invite=ABCD2345'), true);
    assert.equal(i18n.isCodeLike('ABCD2345'), true);
    assert.equal(i18n.isCodeLike('Prepd recovery codes'), false);
    assert.equal(i18n.isCodeLike('ABCD'), false);
    assert.equal(typeof i18n.forgetDynamic, 'function');
    i18n.forgetDynamic();
    assert.equal(storage.getItem('prepd_dyn_fr'), null);
    assert.equal(storage.getItem('prepd_dyn_ar'), null);
  } finally {
    restoreGlobal('localStorage', hadLS, oldLS);
  }
});

test('timers clearAll removes saved timers and notifies subscribers', async () => {
  const storage = makeStorage();
  const hadLS = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const oldLS = globalThis.localStorage;
  globalThis.localStorage = storage;
  try {
    storage.setItem('prepd_timers', JSON.stringify([{ id: 't1', label: 'Soup', secs: 60, end: Date.now() + 60000 }]));
    const timers = await import('../timers.js?client-safety=1');
    let calls = 0;
    const off = timers.onTick(() => { calls++; });
    timers.clearAll();
    off();
    assert.deepEqual(timers.all(), []);
    assert.equal(storage.getItem('prepd_timers'), null);
    assert.ok(calls >= 1);
  } finally {
    restoreGlobal('localStorage', hadLS, oldLS);
  }
});

test('referral inviteCodes keeps the first code and the newer fallback', async () => {
  const storage = makeStorage();
  const hadLS = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const oldLS = globalThis.localStorage;
  globalThis.localStorage = storage;
  try {
    storage.setItem('prepd_invite', JSON.stringify({ first: 'AAAAAAA2', last: 'BBBBBBB3', at: Date.now() }));
    const referral = await import('../referral.js?client-safety=1');
    assert.deepEqual(referral.inviteCodes(), ['AAAAAAA2', 'BBBBBBB3']);
    assert.equal(referral.firstInviteCode(), 'AAAAAAA2');
    storage.setItem('prepd_invite', JSON.stringify({ first: 'AAAAAAA2', last: 'AAAAAAA2', at: Date.now() }));
    assert.deepEqual(referral.inviteCodes(), ['AAAAAAA2']);
    storage.setItem('prepd_invite', JSON.stringify({ first: 'AAAAAAA2', last: 'BBBBBBB3', at: Date.now() - 8 * 864e5 }));
    assert.deepEqual(referral.inviteCodes(), []);
  } finally {
    restoreGlobal('localStorage', hadLS, oldLS);
  }
});

test('cloud sync compression uses the Worker gzip envelope only for larger bodies', async () => {
  const cloud = await import('../cloud.js?client-safety=1');
  const small = { dev: 'd', since: 0, rows: [] };
  assert.equal(await cloud.encodeSyncBody(small), JSON.stringify(small));
  const large = { dev: 'd', since: 0, rows: [{ t: 'recipes', id: '1', u: 1, d: 0, v: { text: 'x'.repeat(30000) } }], note: 'repeat '.repeat(3000) };
  const encoded = await cloud.encodeSyncBody(large);
  const env = JSON.parse(encoded);
  assert.equal(typeof env.__sync_gz, 'string');
  assert.ok(encoded.length < JSON.stringify(large).length);
  const bytes = Uint8Array.from(atob(env.__sync_gz), c => c.charCodeAt(0));
  const plain = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  assert.deepEqual(JSON.parse(plain), large);
});

test('service worker clones a response before the first await', () => {
  const src = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const start = src.indexOf('const putIn=async');
  const end = src.indexOf('self.addEventListener', start);
  const fn = src.slice(start, end);
  assert.ok(fn.indexOf('res.clone()') >= 0 && fn.indexOf('res.clone()') < fn.indexOf('await caches.open(V)'));
});
