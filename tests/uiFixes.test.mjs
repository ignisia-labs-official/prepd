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

test('bug 2: the dish sheet is solid, not see-through', () => {
  const html = read('index.html');
  const rule = html.match(/\.sheet\{position:fixed[^}]*\}/);
  assert.ok(rule, 'base .sheet rule exists');
  assert.match(rule[0], /background:var\(--card\)/, 'sheet uses the solid card colour');
  assert.ok(!/background:var\(--glass\)/.test(rule[0]), 'sheet does not use the translucent glass colour');
  assert.ok(!/rgba\(255,255,255,\.?9/.test(rule[0]), 'sheet background is not near-opaque white');
});

test('bug 6: the sheet header contains the close button so the title sits cleanly below it', () => {
  const html = read('index.html');
  const grab = html.match(/\.grab\{[^}]*\}/);
  assert.ok(grab, 'grab bar rule exists');
  const h = grab[0].match(/(?:^|;)height:([\d.]+)rem/);
  assert.ok(h && Number(h[1]) >= 2.5, 'grab bar is at least as tall as the close button');
  assert.match(grab[0], /display:flex/);
  assert.match(grab[0], /flex:0 0 auto/, 'grab bar does not shrink when sheet content is long');
  const minH = grab[0].match(/(?:^|;)min-height:([\d.]+)rem/);
  assert.ok(minH && Number(minH[1]) >= 2.5, 'grab bar keeps a minimum height for the close button');
  const x = html.match(/\.grab \.x\{[^}]*\}/);
  assert.ok(x, 'close button rule exists');
  assert.match(x[0], /top:50%/);
  assert.match(x[0], /translateY\(-50%\)/);
  assert.match(x[0], /width:2\.4rem;height:2\.4rem/);
});

test('bug 7: pantry rows show the real amount, not the tenths copy', () => {
  const app = read('app.js');
  assert.ok(!/import \{[^}]*convertMetricToFractionalUI/.test(app), 'fraction helper is not imported in app.js');
  assert.ok(!/convertMetricToFractionalUI\(/.test(app), 'pantry row no longer prints the old fraction string');
  const rowLine = app.split('\n').find(l => l.includes('const inner =') && l.includes('badge(i.name)'));
  assert.ok(rowLine, 'pantry row template exists');
  assert.ok(rowLine.includes('${esc(amt(i))}'), 'pantry row shows the clean amount from amt(i)');
});

test('bug 4: the meal sheet hides the kcal stat cell when there is no real value', () => {
  const app = read('app.js');
  assert.match(app, /const kcEach = Math\.round\(kcal\(r\) \/ srv\);/);
  assert.match(app, /r\.ingredients\.length && kcEach > 0 \? `<div><b>\$\{kcEach\}<\/b><span>kcal each<\/span><\/div>` : ''/);
  assert.ok(!/r\.ingredients\.length \? `<div><b>\$\{Math\.round\(kcal\(r\) \/ srv\)\}<\/b>/.test(app), 'old zero kcal cell is removed');
});

test('bug 3: onboarding slides show real copy, not mock labels, and every string is in the catalogs', () => {
  const app = read('app.js');
  const a = app.indexOf('async function welcome()'), b = app.indexOf('async function maybeWelcome()');
  assert.ok(a > 0 && b > a);
  const block = app.slice(a, b);
  const fakes = ['Paneer butter masala', 'Masala omelette', 'Chana masala', 'Missing: chickpeas (100 g)', '200 g → 50 g', '1 pack (200 g)', 'Step 2 of 4', 'Simmer for 10 minutes.', 'I ate this</button>', 'tabindex="-1"', 'class="grab"'];
  for (const f of fakes) assert.ok(!block.includes(f), `onboarding no longer shows mock content: ${f}`);
  const en = JSON.parse(read('lang/en.json')).ui;
  const keys = [...new Set([...block.matchAll(/T\((['"])((?:\\.|(?!\1).)*)\1\)/g)].map(m => m[2]))];
  assert.ok(keys.length >= 20, 'onboarding strings are wrapped for translation');
  for (const k of keys) assert.equal(typeof en[k], 'string', `catalog has onboarding key: ${k}`);
  const copy = [
    'Dishes whose ingredients are all in your pantry.',
    'Dishes that need a few items, with the exact gap.',
    'Logs the meal and takes its ingredients off your pantry.',
    'Shows the real amount you have left.',
    'Adds the missing amount in whole packs.',
    'Plan breakfast, lunch and dinner for any day.',
    'See the whole week at a glance.',
    'Steps with a time get a timer button.',
    'One step at a time in large text.'
  ];
  for (const k of copy) assert.ok(block.includes(`T('${k}')`), `uses real copy: ${k}`);
  for (const f of ['zh', 'hi', 'es', 'ar', 'fr']) {
    const ui = JSON.parse(read(`lang/${f}.json`)).ui;
    for (const k of keys) assert.ok(typeof ui[k] === 'string' && ui[k].trim(), `${f} has onboarding copy: ${k}`);
  }
});
