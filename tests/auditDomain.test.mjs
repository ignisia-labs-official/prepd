import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptLine, ocrLines } from '../receiptParser.js';
import { nk, pkgFor, sizeText, groceryText, setProfiles, getProfiles, takeUnresolved, toGrams, convertAmount, isStaple, deductIngredientsFromPantry } from '../inventoryEngine.js';
import { resolveUnits, RETRY_MS } from '../units.js';
import { splitSteps, parseSteps } from '../steps.js';
import { grocerySection } from '../grocerySections.js';
import { suspect } from '../quality.js';
import { reprice, parseIngredients } from '../ingredientParser.js';
import { words, rel } from '../recipeFinder.js';
import { findMakeable } from '../cookNow.js';
import { loadEngine } from '../engine.js';
import * as diet from '../diet.js';

const realFetch = globalThis.fetch;
const dietResult = (preset, text) => {
  diet.setDiet({ p: [preset], c: [], s: 0 });
  const r = diet.check(text);
  return !r ? 'safe' : r.maybe ? 'maybe' : 'flag';
};

test('H3/L22: receipt parser strips @ rates, keeps labels, reads multipacks, brand digits and count units', () => {
  assert.equal(receiptLine('Milk 500 ml @ 45.00'), '500 ml milk');
  assert.equal(receiptLine('Milk 500 ml @45'), '500 ml milk');
  assert.equal(receiptLine('Milk 500 ml @ 45.00 2'), '500 ml milk');
  assert.equal(receiptLine('2 @ 45.00 Milk 500 ml'), '1000 ml milk');
  assert.equal(receiptLine('Basmati Rice 1kg 2 @ 45.00 90.00'), '2 kg basmati rice');
  assert.equal(receiptLine('Milk 500 ml 2 @ 45.00'), '1000 ml milk');
  assert.equal(receiptLine('Milk 500 ml 2 45.00'), '1000 ml milk');
  assert.equal(receiptLine('MRP 45.00 Milk'), '1 milk');
  assert.equal(receiptLine('MRP 45.00 Milk 500 ml'), '500 ml milk');
  assert.equal(receiptLine('Milk 500 ml MRP 45.00'), '500 ml milk');
  assert.equal(receiptLine('Tropicana 500mlx2 120.00'), '1000 ml tropicana');
  assert.equal(receiptLine('Tropicana 2x500ml 120.00'), '1000 ml tropicana');
  assert.equal(receiptLine('5 Star 50 g'), '50 g 5 star');
  assert.equal(receiptLine('Notebook 500 sheets 60.00'), '500 notebook');
  // Empty lines array must fall back to OCR blocks.
  const blocks = { lines: [], blocks: [{ paragraphs: [{ lines: [{ text: 'Block line', confidence: 77 }] }] }] };
  assert.equal(ocrLines(blocks)[0].text, 'Block line');
  assert.equal(ocrLines(blocks)[0].conf, 77);
});

test('H4: inventory synonyms match the engine (milk, flour, cheese, cream, besan, semolina, pulses, spices)', () => {
  const pairs = [
    ['milk', 'whole milk'], ['flour', 'all-purpose flour'], ['flour', 'plain flour'], ['flour', 'maida'],
    ['cheese', 'cheddar cheese'], ['cream', 'heavy cream'], ['besan', 'gram flour'],
    ['semolina', 'sooji'], ['semolina', 'rava'], ['semolina', 'suji'], ['kidney beans', 'rajma'],
    ['black pepper', 'peppercorns'], ['coriander powder', 'ground coriander'],
    ['tamarind', 'tamarind paste'], ['ketchup', 'tomato ketchup']
  ];
  for (const [a, b] of pairs) assert.equal(nk(a), nk(b), `${a} == ${b}`);
  assert.notEqual(nk('atta'), nk('flour'), 'atta stays separate from flour');

  const helpers = { norm: nk, convert: (q, f, t, n) => convertAmount(q, f, t, n), staple: isStaple };
  const make = (id, name, ingredients) => ({ id, name, servings: 2, ingredients });
  const besan = findMakeable([make(1, 'Chilla', [{ name: 'gram flour', qty: 100, unit: 'g' }])], [{ name: 'besan', qty: 100, unit: 'g' }], helpers);
  assert.deepEqual(besan.canMake.map(x => x.recipe.name), ['Chilla']);
  const milk = findMakeable([make(2, 'Milk drink', [{ name: 'milk', qty: 200, unit: 'ml' }])], [{ name: 'whole milk', qty: 200, unit: 'ml' }], helpers);
  assert.deepEqual(milk.canMake.map(x => x.recipe.name), ['Milk drink']);
  const roti = findMakeable([make(3, 'Roti', [{ name: 'flour', qty: 100, unit: 'g' }])], [{ name: 'atta', qty: 100, unit: 'g' }], helpers);
  assert.equal(roti.canMake.length, 0);
  assert.equal(roti.needMore.length, 1);
});

test('M8: diet improves dairy, gluten, insect, safe-label and plant-substitute handling', () => {
  const cases = [
    ['vegan', '1 cup latte', 'flag'], ['vegan', '1 cup oat latte', 'safe'], ['vegan', '1 cup cappuccino', 'flag'],
    ['vegan', '1 cup custard', 'flag'], ['vegan', '1 cup chocolate mousse', 'flag'], ['vegan', '1 cup panna cotta', 'flag'],
    ['vegan', '1 cup tiramisu', 'flag'], ['vegan', '1 cup kheer', 'flag'], ['vegan', '1 cup basundi', 'flag'], ['vegan', '1 cup shrikhand', 'flag'],
    ['vegan', '1 cup vegan omelette', 'safe'], ['vegan', '1 cup vegan ghee', 'safe'],
    ['eggless', '1 cup egg-free omelette', 'safe'], ['eggless', '1 cup egg free omelette', 'safe'],
    ['soy_free', '1 tbsp soy-free lecithin', 'safe'], ['soy_free', '1 tbsp soy free lecithin', 'safe'],
    ['gluten_free', '1 cup lasagna', 'flag'], ['gluten_free', '1 cup lasagne', 'flag'],
    ['gluten_free', '1 cup croissant', 'flag'], ['gluten_free', '1 cup brioche', 'flag'],
    ['gluten_free', '1 cup challah', 'flag'], ['gluten_free', '1 cup ale', 'flag'], ['gluten_free', '1 cup ginger ale', 'safe'],
    ['vegetarian', '1 tbsp carmine', 'flag'],
    ['vegetarian', '1 cup cauliflower wings', 'safe'], ['vegetarian', '1 cup mushroom steak', 'safe'],
    ['vegetarian', '1 cup veggie meatballs', 'safe'], ['vegetarian', '1 cup coconut bacon', 'safe'],
    ['vegetarian', '1 cup tempeh bacon', 'safe'], ['vegetarian', '1 cup beyond burger', 'safe'],
    ['vegetarian', '1 cup impossible burger', 'safe'], ['vegetarian', '1 cup banana blossom fish', 'safe'],
    ['vegetarian', '1 cup vegetarian fish', 'flag'], ['no_pork', '2 slices coconut bacon', 'safe'], ['no_beef', '1 cup mushroom steak', 'safe']
  ];
  for (const [preset, text, expected] of cases) assert.equal(dietResult(preset, text), expected, `${preset} | ${text}`);
  diet.setDiet({ p: [], c: [], s: 0 });
});

test('M9: transient unit lookups back off and are not stored as permanently tried', async () => {
  const oldFetch = globalThis.fetch;
  await loadEngine();
  try {
    setProfiles({});
    toGrams(2, 'pcs', 'zzqxblarg fruit');
    assert.deepEqual(takeUnresolved(), ['zzqxblarg fruit']);
    toGrams(2, 'pcs', 'zzqxblarg fruit');
    // A failing lookup stores a retry time, not tried:1.
    await resolveUnits({ getProfile: async () => null, usda: async () => ({ state: 'error' }), save: async () => { }, contribute: async () => { } });
    const k = 'zzqxblarg fruit', entry = getProfiles()[k];
    assert.equal(entry.tried, undefined);
    assert.ok(Number.isFinite(entry.triedAt));
    // gp respects the backoff: the item is not queued again right away.
    toGrams(2, 'pcs', 'zzqxblarg fruit');
    assert.deepEqual(takeUnresolved(), []);
    // After the backoff window a definitive miss marks it tried.
    let calls = 0;
    await resolveUnits({
      now: Date.now() + RETRY_MS + 1000, take: () => [k], getProfile: async () => null,
      usda: async () => { calls++; return { state: 'none' }; }, save: async () => { }, contribute: async () => { }
    });
    assert.equal(calls, 1);
    assert.equal(getProfiles()[k].tried, 1);
    assert.equal(getProfiles()[k].triedAt, undefined);
    toGrams(2, 'pcs', 'zzqxblarg fruit');
    assert.deepEqual(takeUnresolved(), []);
  } finally { globalThis.fetch = oldFetch; }
});

test('M9: client USDA lookup distinguishes found:false, network errors and HTTP failures', async () => {
  const oldFetch = globalThis.fetch;
  await loadEngine();
  const run = async (name, impl, getProfile = async () => null) => {
    setProfiles({});
    globalThis.fetch = impl;
    toGrams(1, 'pcs', name);
    const changed = await resolveUnits({ getProfile, save: async () => { }, contribute: async () => { } });
    return { entry: getProfiles()[Object.keys(getProfiles())[0]], changed };
  };
  try {
    const none = await run('qqzz wibble', async () => new Response(JSON.stringify({ found: false }), { status: 200 }));
    assert.equal(none.entry.tried, 1);
    const http = await run('eezz wibble', async () => new Response('oops', { status: 503 }));
    assert.equal(http.entry.tried, undefined);
    assert.ok(Number.isFinite(http.entry.triedAt));
    const offline = await run('wwzz wibble', async () => { throw new Error('offline'); });
    assert.equal(offline.entry.tried, undefined);
    assert.ok(Number.isFinite(offline.entry.triedAt));
    // A failed community lookup is transient even when USDA has no data.
    const cloudFail = await run('cczz wibble', async () => new Response(JSON.stringify({ found: false }), { status: 200 }), async () => undefined);
    assert.equal(cloudFail.entry.tried, undefined);
    assert.ok(Number.isFinite(cloudFail.entry.triedAt));
    const ok = await run('ppzz wibble', async () => new Response(JSON.stringify({ found: true, pc: 12.5, d: null }), { status: 200 }));
    assert.equal(ok.changed, true);
    assert.equal(ok.entry.pc, 12.5);
    assert.equal(ok.entry.src, 'usda');
    assert.equal(ok.entry.tried, undefined);
  } finally { globalThis.fetch = oldFetch; setProfiles({}); }
});

test('M10: steps split inline and colon markers while keeping engine agreement', async () => {
  await loadEngine();
  assert.deepEqual(splitSteps('Step 1. Chop onions. Step 2. Fry them.'), ['Chop onions.', 'Fry them.']);
  assert.deepEqual(splitSteps('step 1. chop onions. step 2. fry them.'), ['chop onions.', 'fry them.']);
  assert.deepEqual(splitSteps('Step 1: Chop onions. Step 2: Fry them.'), ['Chop onions.', 'Fry them.']);
  assert.deepEqual(splitSteps('Step 1: Chop onions\nStep 2: Fry them'), ['Chop onions', 'Fry them']);
  assert.deepEqual(splitSteps('1. Chop onions 2. Fry them'), ['Chop onions', 'Fry them']);
  const timers = parseSteps('Step 1. Boil 10 minutes. Step 2. Simmer 5 minutes.');
  assert.deepEqual(timers.map(s => s.text), ['Boil 10 minutes.', 'Simmer 5 minutes.']);
  assert.deepEqual(timers.map(s => s.timers.map(t => t.seconds)), [[600], [300]]);
});

test('M11/L25: unknown swaps clear macros, suspect accepts engine aliases, diet filters alternatives', async () => {
  await loadEngine();
  const unknown = reprice({ qty: 1, unit: 'cup' }, 'zzqx nonexistent food');
  assert.deepEqual(unknown.macros, { calories: 0, protein: 0, carbs: 0, fat: 0 });
  const badQty = reprice({ qty: 'abc', unit: 'cup' }, 'gram flour');
  assert.deepEqual(badQty.macros, { calories: 0, protein: 0, carbs: 0, fat: 0 });
  const known = reprice({ qty: 100, unit: 'g' }, 'gram flour');
  assert.ok(known.macros.calories > 0 && Number.isFinite(known.macros.fat));
  assert.equal(suspect('1 cup gram flour', 'besan'), false);
  assert.equal(suspect('1 cup gram flour', 'Paneer'), true);
  diet.setDiet({ p: [], c: [], s: 0 });
  const plain = await parseIngredients('1 cup gram flour');
  assert.ok(plain[0].alts.includes('All-Purpose Flour'));
  diet.setDiet({ p: ['gluten_free'], c: [], s: 0 });
  const filtered = await parseIngredients('1 cup gram flour');
  assert.deepEqual(filtered[0].alts, []);
  diet.setDiet({ p: [], c: [], s: 0 });
});

test('L23: grocery sections use word boundaries and keep prepared goods out of produce', () => {
  const cases = [
    ['Egg Noodles', 'dry'], ['chickpeas', 'dry'], ['Chickpeas', 'dry'], ['tomato ketchup', 'dry'],
    ['tomato sauce', 'dry'], ['apple cider vinegar', 'dry'], ['mango jam', 'dry'], ['ginger tea', 'dry'],
    ['garlic powder', 'dry'], ['Eggs', 'dairy'], ['green chili', 'produce'], ['peas', 'produce'],
    ['coriander leaves', 'produce'], ['coriander powder', 'dry'], ['canned tomatoes', 'dry'], ['butter beans', 'produce']
  ];
  for (const [name, expected] of cases) assert.equal(grocerySection(name), expected, name);
});

test('L24: pantry deduction validates bad input, package sizes and small quantities', async () => {
  let logged = null;
  const recipes = {
    r: {
      id: 'r', name: 'Dal', servings: 2,
      ingredients: [
        { name: 'toor dal', qty: 100, unit: 'g', macros: { calories: 350, protein: 24, carbs: 60, fat: 1.5 } },
        { name: 'rice', qty: 50, unit: 'g', macros: { calories: 'bad', protein: NaN, carbs: 10, fat: 1 } },
        { name: 'salt', qty: 1, unit: 'tsp', taste: true },
        { name: 'water', qty: 1, unit: 'cup' },
        { name: 'broken', qty: 'abc', unit: 'g' },
        { name: 'toor dal', qty: -5, unit: 'g' }
      ]
    },
    bad: { id: 'bad', name: 'Bad', ingredients: 'not-an-array', servings: 1 }
  };
  const store = {
    recipes: { get: async id => recipes[id] },
    pantryItems: {
      toArray: async () => [{ id: 1, name: 'toor dal', qty: 0.05, unit: 'kg' }, { id: 2, name: 'junk', qty: 'x', unit: 'g' }],
      bulkDelete: async () => { }, bulkPut: async () => { }
    },
    nutritionLogs: { add: async x => { logged = x; } },
    transaction: async (a, b, c, fn) => { await fn(); }
  };
  const res = await deductIngredientsFromPantry('r', 1, { store });
  assert.deepEqual(res.missing, [{ name: 'toor dal', qty: 50, unit: 'g' }, { name: 'rice', qty: 50, unit: 'g' }]);
  assert.ok(res.missing.every(m => Number.isFinite(m.qty)));
  assert.equal(logged.calories, 350);
  assert.equal(logged.protein, 24);
  assert.equal(logged.carbs, 70);
  assert.equal(logged.fat, 2.5);
  assert.ok(Object.values(logged).filter(v => typeof v === 'number').every(Number.isFinite));
  logged = null;
  const bad = await deductIngredientsFromPantry('bad', NaN, { store, logMeal: false });
  assert.deepEqual(bad.missing, []);
  assert.equal(logged, null);
  await assert.rejects(() => deductIngredientsFromPantry('nope', 1, { store }), /Recipe not found/);

  assert.deepEqual(pkgFor({ name: 'Egg noodles', unit: 'g' }), { n: 'pack', size: 250, unit: 'g' });
  assert.deepEqual(pkgFor({ name: 'Vanilla ice cream', unit: 'ml' }), { n: 'tub', size: 500, unit: 'ml' });
  assert.equal(pkgFor({ name: 'Eggs', unit: 'pcs' }).n, 'tray');
  assert.equal(sizeText(0.08, 'g'), '0.08 g');
  assert.equal(sizeText(0.04, 'g'), '0.04 g');
  assert.equal(sizeText(1500, 'g'), '1.5 kg');
  assert.equal(sizeText(2, 'kg'), '2 kg');
  const g = groceryText({ name: 'saffron', qty: 0.08, unit: 'g', pkg: { n: 'pack', size: 1, unit: 'g' }, packs: 1 });
  assert.equal(g.title, '1 pack (1 g) · saffron');
  assert.equal(g.sub, 'needs 1 g');
  assert.ok(!/recipe needs/i.test(g.title + ' ' + g.sub), 'list row has no recipe sentence');
  const g2 = groceryText({ name: 'Eggs', qty: 2, unit: 'pcs', pkg: { n: 'tray', size: 6, unit: 'pcs' }, packs: 1 });
  assert.deepEqual(g2, { title: '1 tray (6 pcs) · Eggs', sub: 'needs 2 pcs' });
});

test('L26: recipe finder tokenizes Unicode, rejects empty queries and avoids short substring matches', () => {
  assert.deepEqual(words('पनीर मसाला Crème brûlée'), ['पनीर', 'मसाला', 'crème', 'brûlée']);
  assert.equal(rel('', 'Anything'), false);
  assert.equal(rel('   ', 'Anything'), false);
  assert.equal(rel('an', 'Banana bread'), false);
  assert.equal(rel('पनीर', 'Paneer masala'), false);
  assert.equal(rel('पनीर', 'पनीर मसाला'), true);
  assert.equal(rel('chicken biryani', 'Chicken Biryani Recipe'), true);
  assert.equal(rel('chicken biryani', 'Chocolate Cake'), false);
});
