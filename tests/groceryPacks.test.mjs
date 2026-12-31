import test from 'node:test';
import assert from 'node:assert/strict';
import { groceryText, setPrefs, pkgFor, convertMetricToFractionalUI } from '../inventoryEngine.js';

const PREFS = {
  packs: {
    onion: { n: 'bag', size: 2000, unit: 'g' },
    'canned tomatoes': { n: 'pack', size: 1000, unit: 'g' },
    egg: { n: 'tray', size: 600, unit: 'g' },
    'vegetable oil': { n: 'bottle', size: 1000, unit: 'ml' },
    salt: { n: 'pack', size: 1000, unit: 'g' },
    'black pepper': { n: 'packet', size: 100, unit: 'g' }
  }
};
const reset = () => setPrefs({ packs: {}, staples: [] });

test('grocery rows show whole packs from Settings', t => {
  setPrefs(PREFS);
  t.after(reset);
  assert.deepEqual(groceryText({ name: 'canned tomatoes', qty: 160, unit: 'g' }), {
    title: '1 pack (1 kg) · canned tomatoes', sub: 'needs 160 g'
  });
  assert.equal(groceryText({ name: 'egg', qty: 0.8, unit: 'pcs' }).title, '1 tray (600 g) · egg');
  assert.equal(groceryText({ name: 'vegetable oil', qty: 0.4, unit: 'tsp' }).title, '1 bottle (1 L) · vegetable oil');
  assert.equal(groceryText({ name: 'onion', qty: 0.4, unit: 'pcs' }).title, '1 bag (2 kg) · onion');
});

test('pack items use their pack unit instead of pcs for salt and pepper', t => {
  setPrefs(PREFS);
  t.after(reset);
  const salt = groceryText({ name: 'salt', qty: 1, unit: 'tsp' });
  const pepper = groceryText({ name: 'black pepper', qty: 1, unit: 'tsp' });
  assert.equal(salt.title, '1 pack (1 kg) · salt');
  assert.equal(pepper.title, '1 packet (100 g) · black pepper');
  for (const row of [salt, pepper]) {
    assert.match(row.sub, /^needs \d+ g$/);
    assert.ok(!/\d\s*pcs?\b/.test(row.title + ' ' + row.sub), 'no pc unit for packed items');
  }
});

test('items with no pack keep their own unit and do not invent one', t => {
  setPrefs(PREFS);
  t.after(reset);
  assert.equal(pkgFor({ name: 'lemon', unit: 'pcs' }), null);
  assert.deepEqual(groceryText({ name: 'lemon', qty: 2, unit: 'pcs' }), { title: 'lemon', sub: '2 pcs' });
  assert.deepEqual(groceryText({ name: 'lemon', qty: 0.4, unit: 'pcs' }), { title: 'lemon', sub: '1 pc' });
});

test('needed amounts larger than one pack round up to several packs', t => {
  setPrefs(PREFS);
  t.after(reset);
  assert.deepEqual(groceryText({
    name: 'canned tomatoes', qty: 2500, unit: 'g',
    pkg: { n: 'pack', size: 1000, unit: 'g' }, packs: 3
  }), { title: '3 packs (1 kg) · canned tomatoes', sub: 'needs 2500 g' });
  assert.deepEqual(groceryText({ name: 'onion', qty: 4.5, unit: 'kg' }), {
    title: '3 bags (2 kg) · onion', sub: 'needs 4500 g'
  });
});

test('fractional recipe amounts never show fractions in the grocery list', t => {
  setPrefs(PREFS);
  t.after(reset);
  const rows = [
    groceryText({ name: 'onion', qty: 0.4, unit: 'pcs' }),
    groceryText({ name: 'egg', qty: 0.8, unit: 'pcs' }),
    groceryText({ name: 'vegetable oil', qty: 0.4, unit: 'tsp' }),
    groceryText({ name: 'canned tomatoes', qty: 160, unit: 'g' })
  ];
  for (const row of rows) {
    assert.ok(!/\d\.\d|0\.\d/.test(row.title + ' ' + row.sub), `no fractions: ${row.title} / ${row.sub}`);
    assert.match(row.sub, /^needs \d+ (g|ml|pc|pcs)$/);
  }
});

test('a fractional stored pack count still shows whole packs', t => {
  setPrefs(PREFS);
  t.after(reset);
  const row = groceryText({ name: 'canned tomatoes', qty: 160, unit: 'g', pkg: { n: 'pack', size: 1000, unit: 'g' }, packs: 0.2 });
  assert.equal(row.title, '1 pack (1 kg) · canned tomatoes');
  assert.equal(row.sub, 'needs 160 g');
  assert.ok(!/0\.2|\d+\.\d/.test(row.title + ' ' + row.sub));
});

test('pantry fill text uses clean amounts, never "~N/10ths full"', () => {
  assert.equal(convertMetricToFractionalUI(0, 300), 'empty');
  assert.equal(convertMetricToFractionalUI(30, 300), '⅛ full');
  assert.equal(convertMetricToFractionalUI(75, 300), '¼ full');
  assert.equal(convertMetricToFractionalUI(100, 300), '⅓ full');
  assert.equal(convertMetricToFractionalUI(150, 300), 'half full');
  assert.equal(convertMetricToFractionalUI(225, 300), '¾ full');
  assert.equal(convertMetricToFractionalUI(270, 300), '⅞ full');
  assert.equal(convertMetricToFractionalUI(300, 300), 'full');
  assert.equal(convertMetricToFractionalUI(50, 0), '', 'no capacity gives no fraction text');
  assert.equal(convertMetricToFractionalUI(NaN, 100), '');
  const clean = /^(empty|full|half full|[\u00bc\u00bd\u00be\u215b\u2159\u2155\u2153\u215c\u2156\u2157\u215d\u2154\u2158\u215a\u215e] full|\d+% full)$/;
  for (const cap of [100, 250, 300, 1000, 3, 7]) {
    for (let i = 0; i <= 37; i++) {
      const txt = convertMetricToFractionalUI(i * cap / 37, cap);
      assert.match(txt, clean, `clean text for ${i}/${37} of ${cap}: ${txt}`);
      assert.ok(!/10ths|~/.test(txt), `no broken fraction copy: ${txt}`);
    }
  }
});

test('D8: grocery rows keep the item unit and sensible pack guesses', t => {
  setPrefs({ packs: {}, staples: [] });
  t.after(reset);
  assert.deepEqual(pkgFor({ name: 'Rice vinegar', unit: 'ml' }), { n: 'bottle', size: 500, unit: 'ml' });
  assert.deepEqual(groceryText({ name: 'Rice vinegar', qty: 250, unit: 'ml' }), {
    title: '1 bottle (500 ml) · Rice vinegar', sub: 'needs 250 ml'
  });
  const ghee = groceryText({ name: 'Ghee', qty: 200, unit: 'g' });
  assert.equal(ghee.title, '1 jar (500 ml) · Ghee');
  assert.equal(ghee.sub, 'needs 200 g', 'a gram need is not relabelled in millilitres');
  assert.deepEqual(pkgFor({ name: 'Butter beans', unit: 'g' }), { n: 'can', size: 400, unit: 'g' });
  assert.deepEqual(pkgFor({ name: 'Milk chocolate', unit: 'g' }), { n: 'bar', size: 100, unit: 'g' });
  assert.deepEqual(pkgFor({ name: 'Rice paper', unit: 'g' }), { n: 'pack', size: 250, unit: 'g' });
});
