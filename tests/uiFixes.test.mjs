import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const lum = hex => {
  const n = hex.replace('#', '');
  const c = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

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

test('index.html colors meet WCAG AA on root and theme surfaces', () => {
  const html = read('index.html');
  const root = html.match(/:root\{([^}]*)\}/)[1];
  const val = name => {
    const h = root.match(new RegExp('--' + name + ':(#[0-9a-fA-F]{3,6})(?=;)'))[1];
    return h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h;
  };
  const acc = val('acc'), accT = val('accT'), mute = val('mute'), warn = val('warn'), bg = val('bg');
  assert.ok(ratio('#ffffff', acc) >= 4.5, 'white on accent');
  assert.ok(ratio(acc, accT) >= 4.5, 'accent on accent tint');
  assert.ok(ratio(mute, '#ffffff') >= 4.5, 'muted text on white');
  assert.ok(ratio(mute, bg) >= 4.5, 'muted text on background');
  assert.ok(ratio(warn, '#ffffff') >= 4.5, 'warning text on white');
  for (const theme of ['#fff3f0', '#fff7f5', '#fff5f0', '#f2f9ff', '#f3fbf5']) {
    assert.ok(ratio(mute, theme) >= 4.5, 'muted text on ' + theme);
  }
  for (const tint of ['#fff0ee', '#fff3f0', '#ffece4', '#e6f3ff', '#e7f7ec']) {
    assert.ok(ratio(acc, tint) >= 4.5, 'accent on ' + tint);
  }
});

test('index.html exposes the offline status and RTL-safe layout hooks', () => {
  const html = read('index.html');
  assert.match(html, /<div id="ob" role="status" aria-live="polite">/);
  assert.match(html, /html\[dir="rtl"\]/);
  assert.ok(!/margin-left|margin-right|padding-left|padding-right|text-align:left/.test(html));
});
