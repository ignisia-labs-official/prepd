import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
test('ui.js no longer installs a global click blocker', async () => {
  const listeners = [];
  const fakeEl = () => ({
    style: {}, dataset: {}, className: '', textContent: '', append() {}, querySelectorAll: () => [],
    before() {}, insertBefore() {}, appendChild() {}, classList: { contains: () => false, add() {} }
  });
  const body = { querySelectorAll: () => [], append() {} };
  globalThis.document = {
    createElement: fakeEl,
    head: { append() {} },
    body,
    addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }),
    querySelectorAll: () => []
  };
  globalThis.MutationObserver = class { observe() {} };
  globalThis.requestAnimationFrame = fn => { fn(); return 1; };
  await import('../ui.js?ui-fixes-test=' + Date.now());
  assert.equal(listeners.filter(x => x.type === 'click').length, 0);
});

test('index.html exposes the offline status and RTL-safe layout hooks', () => {
  const html = read('index.html');
  assert.match(html, /<div id="ob" role="status" aria-live="polite">/);
  assert.match(html, /html\[dir="rtl"\]/);
  assert.ok(!/margin-left|margin-right|padding-left|padding-right|text-align:left/.test(html));
});
