import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROCERY_SECTIONS, SECTION_LABELS, grocerySection, groupBySection
} from '../grocerySections.js';
import {
  PRICE_KEY, priceKey, packCount, normalizePrices, estimateWeekly, formatEstimate
} from '../costEstimate.js';

test('grocery sections use the fixed store order and labels', () => {
  assert.deepEqual(GROCERY_SECTIONS, ['produce', 'dairy', 'meat', 'dry', 'frozen', 'other']);
  assert.deepEqual(SECTION_LABELS, {
    produce: 'Produce', dairy: 'Dairy', meat: 'Meat', dry: 'Dry goods', frozen: 'Frozen', other: 'Other'
  });
});

test('classifies common items into the right store sections', () => {
  const cases = [
    ['Tomatoes', 'produce'], ['yellow onion', 'produce'], ['baby spinach', 'produce'],
    ['coriander leaves', 'produce'], ['curry leaves', 'produce'], ['green chili', 'produce'],
    ['bell pepper', 'produce'], ['butter beans', 'produce'], ['frozen peas', 'frozen'],
    ['Frozen mixed vegetables', 'frozen'], ['vanilla ice cream', 'frozen'],
    ['Milk', 'dairy'], ['plain yogurt', 'dairy'], ['paneer', 'dairy'], ['Eggs', 'dairy'],
    ['butter', 'dairy'], ['cream cheese', 'dairy'],
    ['chicken breast', 'meat'], ['minced mutton', 'meat'], ['prawns', 'meat'], ['tuna', 'meat'],
    ['basmati rice', 'dry'], ['whole wheat flour', 'dry'], ['toor dal', 'dry'], ['pasta', 'dry'],
    ['chili powder', 'dry'], ['coriander powder', 'dry'], ['black pepper', 'dry'],
    ['coconut milk', 'dry'], ['peanut butter', 'dry'], ['almond butter', 'dry'], ['olive oil', 'dry'],
    ['tea', 'dry'], ['canned tomatoes', 'dry']
  ];
  for (const [name, expected] of cases) assert.equal(grocerySection(name), expected, name);
});

test('uses the optional category for unknown names and defaults unknown to Other', () => {
  assert.equal(grocerySection({ name: 'Paneer', category: 'dairy' }), 'dairy');
  assert.equal(grocerySection({ name: 'Mystery block', category: 'frozen' }), 'frozen');
  assert.equal(grocerySection({ name: 'Tofu', category: 'produce' }), 'produce');
  assert.equal(grocerySection({ name: 'Mystery box', category: 'dry goods' }), 'dry');
  for (const name of ['napkins', 'dish soap', 'batteries', '']) assert.equal(grocerySection(name), 'other');
  assert.equal(grocerySection(null), 'other');
  assert.equal(grocerySection({}), 'other');
});

test('groupBySection orders sections, omits empty ones and keeps item order', () => {
  const items = [
    { id: 1, name: 'Rice' },
    { id: 2, name: 'Napkins' },
    { id: 3, name: 'Onion' },
    { id: 4, name: 'Milk' },
    { id: 5, name: 'Tomato' },
    { id: 6, name: 'Frozen peas' },
    { id: 7, name: 'Chicken' },
    { id: 8, name: 'Soap' }
  ];
  const groups = groupBySection(items);
  assert.deepEqual(groups.map(g => g.section), ['produce', 'dairy', 'meat', 'dry', 'frozen', 'other']);
  assert.deepEqual(groups.map(g => g.label), ['Produce', 'Dairy', 'Meat', 'Dry goods', 'Frozen', 'Other']);
  assert.deepEqual(groups.find(g => g.section === 'produce').items.map(i => i.id), [3, 5]);
  assert.deepEqual(groups.find(g => g.section === 'other').items.map(i => i.id), [2, 8]);
  assert.deepEqual(groups.find(g => g.section === 'dry').items.map(i => i.id), [1]);
  const partial = groupBySection(['Rice', 'Onions']);
  assert.deepEqual(partial.map(g => g.section), ['produce', 'dry']);
  assert.deepEqual(groupBySection([]), []);
  assert.deepEqual(groupBySection(items, i => i.id === 1 ? 'bogus' : 'frozen').map(g => g.section), ['frozen', 'other']);
});

test('cost helpers handle keys, packs and invalid prices', () => {
  assert.equal(PRICE_KEY, 'itemPrices');
  assert.equal(priceKey('  Peanut   Butter '), 'peanut butter');
  assert.equal(priceKey(null), '');
  assert.equal(packCount({ pkg: { n: 'bag', size: 500, unit: 'g' }, packs: 3 }), 3);
  assert.equal(packCount({ pkg: { n: 'bag' }, packs: 0 }), 1);
  assert.equal(packCount({ packs: 4 }), 1);
  assert.equal(packCount(null), 1);
  assert.deepEqual(normalizePrices(null), {});
  assert.deepEqual(normalizePrices([]), {});
  assert.deepEqual(normalizePrices({
    ' Rice ': '2.499', Milk: 3, Bad: -1, Zero: 0, Text: 'abc', Empty: ' ', Inf: Infinity, Huge: 9e9
  }), { rice: 2.5, milk: 3, huge: 1000000 });
  const polluted = normalizePrices({ ['__proto__']: 5, constructor: 4, salt: 1 });
  assert.deepEqual(Object.keys(polluted), ['salt']);
  assert.equal(({}).salt, undefined);
});

test('weekly estimate sums priced items once per pack and counts missing prices', () => {
  const items = [
    { name: 'Rice', qty: 500, unit: 'g', pkg: { n: 'bag', size: 5000, unit: 'g' }, packs: 2 },
    { name: 'Milk', qty: 1000, unit: 'ml' },
    { name: 'Onion', qty: 500, unit: 'g' },
    { name: 'Soap', qty: 1, unit: 'pcs' }
  ];
  const prices = { rice: 10, MILK: '2.5', onion: 0, soap: -3 };
  const est = estimateWeekly(items, prices);
  assert.deepEqual(est, { total: 22.5, priced: 2, missing: 2, count: 4 });
  assert.deepEqual(estimateWeekly([], prices), { total: 0, priced: 0, missing: 0, count: 0 });
  assert.deepEqual(estimateWeekly(items, null), { total: 0, priced: 0, missing: 4, count: 4 });
});

test('formatEstimate shows a whole-dollar rough total', () => {
  assert.equal(formatEstimate(62), '$62');
  assert.equal(formatEstimate(62.4), '$62');
  assert.equal(formatEstimate(62.5), '$63');
  assert.equal(formatEstimate(0), '$0');
  assert.equal(formatEstimate(-5), '$0');
  assert.equal(formatEstimate(NaN), '$0');
  assert.equal(formatEstimate('12.2'), '$12');
});

test('cost uses whole packs only, matching the grocery list display', () => {
  assert.equal(packCount({ pkg: { n: 'bag', size: 1000, unit: 'g' }, packs: 0.2 }), 1);
  assert.equal(packCount({ pkg: { n: 'bag', size: 1000, unit: 'g' }, packs: 2.01 }), 3);
  assert.equal(packCount({ pkg: { n: 'bag' }, packs: -3 }), 1);
  assert.equal(packCount({ pkg: { n: 'bag' }, packs: 'abc' }), 1);
  assert.equal(packCount({ pkg: { n: 'bag' }, packs: 1e12 }), 10000);
  const est = estimateWeekly([{ name: 'Tomato puree', packs: 0.2, pkg: { n: 'pack', size: 1000, unit: 'g' } }], { 'tomato puree': 100 });
  assert.deepEqual(est, { total: 100, priced: 1, missing: 0, count: 1 });
});

test('audit regression: stocks, soups, plant butters, chips, flakes and tinned fish are dry goods', () => {
  const dry = ['chicken stock', 'beef broth', 'fish stock', 'vegetable stock', 'chicken soup', 'tomato soup',
    'cocoa butter', 'sunflower butter', 'soy butter', 'potato chips', 'banana chips', 'chilli flakes',
    'canned tuna', 'tinned fish', 'tinned meat', 'canned chicken'];
  for (const name of dry) assert.equal(grocerySection(name), 'dry', name);
  // Fresh meat, dairy, eggs and butter beans keep their own sections.
  assert.equal(grocerySection('tuna'), 'meat');
  assert.equal(grocerySection('chicken breast'), 'meat');
  assert.equal(grocerySection('butter'), 'dairy');
  assert.equal(grocerySection('cocoa'), 'other');
  assert.equal(grocerySection('potato'), 'produce');
  assert.equal(grocerySection('banana'), 'produce');
  assert.equal(grocerySection('butter beans'), 'produce');
  assert.equal(grocerySection('egg noodles'), 'dry');
});
