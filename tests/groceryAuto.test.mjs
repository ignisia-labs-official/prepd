// Regression tests for the automatic grocery list builder.
// The old check rebuilt the auto rows from upcoming plans and deleted every auto row that was
// not a current shortage, so a removed or checked-off item came back every time. These tests
// run the real checkUpcomingMenuShortages against an in-memory fake store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkUpcomingMenuShortages, planAutoGrocery, setPrefs, setProfiles, nk } from '../inventoryEngine.js';
import { today } from '../db.js';

const PKG_CHICKEN = { n: 'pack', size: 1000, unit: 'g' };
const PKG_ONION = { n: 'bag', size: 2000, unit: 'g' };

function table(rows, seq) {
  return {
    rows, deletes: [], adds: 0, puts: 0,
    async toArray() { return rows.slice() },
    async bulkGet(ids) { return ids.map(id => rows.find(r => r.id === id)) },
    async bulkAdd(list) { for (const r of list) { rows.push({ ...r, id: r.id ?? ++seq.n }); this.adds++ } },
    async bulkPut(list) {
      for (const r of list) {
        const i = rows.findIndex(x => x.id === r.id);
        if (i >= 0) rows[i] = { ...r }; else rows.push({ ...r, id: r.id ?? ++seq.n });
        this.puts++;
      }
    },
    async bulkDelete(ids) {
      this.deletes.push(...ids);
      for (const id of ids) { const i = rows.findIndex(x => x.id === id); if (i >= 0) rows.splice(i, 1) }
    }
  };
}

function makeStore({ recipes = [], mealPlans = [], pantryItems = [], groceryList = [], autoList } = {}) {
  const seq = { n: 1000 };
  const kv = new Map(Object.entries(autoList ? { autoList } : {}).map(([k, v]) => [k, { key: k, value: v }]));
  const appSettings = {
    async get(k) { return kv.get(k) },
    async put(row) { kv.set(row.key, { ...row }); return row.key },
    value: k => kv.get(k)?.value
  };
  return {
    recipes: table(recipes, seq), mealPlans: table(mealPlans, seq), pantryItems: table(pantryItems, seq), groceryList: table(groceryList, seq),
    appSettings,
    async transaction(mode, ...args) { const fn = args[args.length - 1]; return fn() }
  };
}

const recipe = () => ({
  id: 1, name: 'Chicken curry', servings: 2, steps: ['Cook.'],
  ingredients: [
    { name: 'Chicken', qty: 500, unit: 'g' },
    { name: 'Onion', qty: 2, unit: 'pcs' },
    { name: 'Water', qty: 1, unit: 'cup' }
  ]
});
const plan = (over = {}) => ({ id: 11, date: today(), slot: 'dinner', recipeId: 1, portions: 2, logged: 0, ...over });
const pantry = () => [{ id: 21, name: 'Chicken', qty: 300, unit: 'g', capacity: 300 }];

const reset = () => { setProfiles({}); setPrefs({ packs: {}, staples: [] }) };
const run = (store, hours = 168) => checkUpcomingMenuShortages(hours, { addToGrocery: true, store });

test('a shortage check adds missing ingredients as auto rows with whole packs', async t => {
  reset(); t.after(reset);
  const store = makeStore({ recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry() });
  const shortages = await run(store);
  assert.equal(shortages.length, 2, 'water is a staple and skipped');
  assert.equal(shortages.changed, true);
  assert.equal(store.groceryList.rows.length, 2);
  const chicken = store.groceryList.rows.find(r => r.name === 'Chicken');
  assert.deepEqual({ qty: chicken.qty, unit: chicken.unit, packs: chicken.packs, pkg: chicken.pkg, auto: chicken.auto, food: chicken.food, checked: chicken.checked },
    { qty: 200, unit: 'g', packs: 1, pkg: PKG_CHICKEN, auto: true, food: true, checked: 0 });
  const onion = store.groceryList.rows.find(r => r.name === 'Onion');
  assert.deepEqual({ qty: onion.qty, unit: onion.unit, packs: onion.packs, pkg: onion.pkg, auto: onion.auto },
    { qty: 2, unit: 'pcs', packs: 1, pkg: PKG_ONION, auto: true });
  assert.deepEqual(store.groceryList.deletes, [], 'nothing is ever deleted');
  assert.deepEqual(store.appSettings.value('autoList'), { chicken: '200|g|1', onion: '2|pcs|1' });

  // A second run with nothing changed writes nothing.
  const before = store.groceryList.rows.map(r => r.id);
  const again = await run(store);
  assert.equal(again.changed, false);
  assert.deepEqual(store.groceryList.rows.map(r => r.id), before, 'rows keep their ids');
  assert.equal(store.groceryList.adds, 2);
});

test('removed auto rows are not re-added for the same need, and other rows are left alone', async t => {
  reset(); t.after(reset);
  const store = makeStore({ recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry() });
  await run(store);
  // The user removes both auto rows, then adds their own items.
  store.groceryList.rows.length = 0;
  store.groceryList.rows.push(
    { id: 501, name: 'Milk', qty: 1, unit: 'l', checked: 0 },
    { id: 502, name: 'Paneer', qty: 200, unit: 'g', pkg: { n: 'pack', size: 200, unit: 'g' }, packs: 1, auto: true, food: true, checked: 0 }
  );
  const res = await run(store);
  assert.equal(res.length, 2, 'the recipe still has a shortage');
  assert.equal(res.changed, false, 'no rows were added, updated or replaced');
  assert.deepEqual(store.groceryList.rows.map(r => r.name), ['Milk', 'Paneer'], 'the list is unchanged');
  assert.deepEqual(store.groceryList.rows[1], { id: 502, name: 'Paneer', qty: 200, unit: 'g', pkg: { n: 'pack', size: 200, unit: 'g' }, packs: 1, auto: true, food: true, checked: 0 },
    'an unrelated auto row (from an old recipe) is not deleted either');
  assert.deepEqual(store.groceryList.deletes, []);
});

test('a manual row with the same name is kept as is and no auto row is added beside it', async t => {
  reset(); t.after(reset);
  const store = makeStore({
    recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry(),
    groceryList: [{ id: 301, name: 'Chicken', qty: 100, unit: 'g', checked: 0 }, { id: 302, name: 'Milk', qty: 1, unit: 'l', checked: 0 }]
  });
  const res = await run(store);
  assert.equal(res.length, 2);
  assert.deepEqual(store.groceryList.rows.find(r => r.id === 301), { id: 301, name: 'Chicken', qty: 100, unit: 'g', checked: 0 }, 'manual row is untouched');
  assert.equal(store.groceryList.rows.filter(r => r.name === 'Chicken').length, 1, 'no duplicate auto row for a manual item');
  assert.equal(store.groceryList.rows.filter(r => r.name === 'Onion' && r.auto).length, 1, 'the missing item is still added');
  assert.equal(store.groceryList.puts, 0, 'manual rows are never updated');
});

test('an existing open auto row is updated in place with the same id', async t => {
  reset(); t.after(reset);
  const store = makeStore({
    recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry(),
    groceryList: [{ id: 601, name: 'Chicken', qty: 999, unit: 'g', pkg: PKG_CHICKEN, packs: 3, auto: true, food: true, checked: 0 }]
  });
  const res = await run(store);
  assert.equal(res.changed, true);
  assert.equal(store.groceryList.rows.length, 2, 'no duplicate: the old auto row is reused');
  const row = store.groceryList.rows.find(r => r.id === 601);
  assert.deepEqual({ qty: row.qty, unit: row.unit, packs: row.packs, auto: row.auto }, { qty: 200, unit: 'g', packs: 1, auto: true });
  assert.ok(store.groceryList.rows.some(r => r.name === 'Onion' && r.auto));
  assert.deepEqual(store.groceryList.deletes, []);
});

test('a checked-off row for the same ingredient prevents adding it again', async t => {
  reset(); t.after(reset);
  const store = makeStore({
    recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry(),
    groceryList: [{ id: 701, name: 'Chicken', qty: 200, unit: 'g', auto: true, food: true, checked: 1, doneAt: Date.now() }]
  });
  // Bought earlier, pantry is short again in this fixture: do not put it back on the list.
  const res = await run(store);
  assert.equal(res.length, 2);
  assert.equal(store.groceryList.rows.filter(r => r.name === 'Chicken').length, 1);
  assert.equal(store.groceryList.rows.find(r => r.name === 'Chicken').checked, 1, 'checked row is untouched');
  assert.equal(store.groceryList.rows.filter(r => r.name === 'Onion').length, 1);
  assert.equal(store.groceryList.rows.filter(r => r.name === 'Chicken' && !r.checked).length, 0);
});

test('rows on another list do not block the main list', async t => {
  reset(); t.after(reset);
  const store = makeStore({
    recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry(),
    groceryList: [{ id: 801, name: 'Chicken', qty: 1, unit: 'kg', checked: 0, listId: 'party' }]
  });
  await run(store);
  const main = store.groceryList.rows.filter(r => !r.listId || r.listId === 'main');
  assert.equal(main.filter(r => r.name === 'Chicken' && r.auto).length, 1, 'the party list row is not a main list row');
  assert.equal(store.groceryList.rows.find(r => r.id === 801).qty, 1, 'party row untouched');
});

test('memory clears when the need goes away, so a later new shortage can add again', async t => {
  reset(); t.after(reset);
  const store = makeStore({ recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry() });
  await run(store);
  store.groceryList.rows.length = 0; // the user clears the auto rows
  // The meal is marked eaten: the need disappears and the memory entry is dropped.
  store.mealPlans.rows[0].logged = 1;
  const none = await run(store);
  assert.equal(none.length, 0);
  assert.equal(none.changed, false);
  assert.deepEqual(store.groceryList.rows, []);
  assert.deepEqual(store.appSettings.value('autoList'), {});
  // A new plan for the same dish later is a new shortage, so the items come back.
  store.mealPlans.rows[0].logged = 0;
  const res = await run(store);
  assert.equal(res.changed, true);
  assert.deepEqual(store.groceryList.rows.map(r => r.name).sort(), ['Chicken', 'Onion']);
});

test('a removed item comes back only when the need itself changes (bigger amount)', async t => {
  reset(); t.after(reset);
  const store = makeStore({ recipes: [recipe()], mealPlans: [plan()], pantryItems: pantry() });
  await run(store);
  store.groceryList.rows.length = 0; // removed by the user
  const same = await run(store);
  assert.equal(same.changed, false);
  assert.deepEqual(store.groceryList.rows, []);
  // A second meal with the same recipe doubles the need: chicken gap 700 g.
  store.mealPlans.rows.push(plan({ id: 12, slot: 'lunch' }));
  const res = await run(store);
  assert.equal(res.changed, true);
  const chicken = store.groceryList.rows.find(r => r.name === 'Chicken');
  assert.ok(chicken, 'a bigger need adds the item again');
  assert.equal(chicken.qty, 700);
  assert.equal(chicken.packs, 1);
});

test('planAutoGrocery is pure and has no delete path', () => {
  const rows = [
    { id: 1, name: 'Paneer', qty: 200, unit: 'g', auto: true, packs: 1, checked: 0 },
    { id: 2, name: 'Milk', qty: 1, unit: 'l', checked: 0 }
  ];
  const shortages = [{ name: 'Chicken', qty: 200, unit: 'g', packs: 1, pkg: PKG_CHICKEN }];
  const out = planAutoGrocery({ shortages, rows, memory: {} });
  assert.deepEqual(Object.keys(out).sort(), ['adds', 'changed', 'memory', 'puts']);
  assert.equal(out.changed, true);
  assert.equal(out.adds.length, 1);
  assert.equal(out.puts.length, 0);
  assert.deepEqual(out.adds[0], { name: 'Chicken', qty: 200, unit: 'g', pkg: PKG_CHICKEN, packs: 1, auto: true, food: true, checked: 0 });
  assert.deepEqual(out.memory, { chicken: '200|g|1' });
  assert.deepEqual(rows.map(r => r.id), [1, 2], 'input rows are not changed');

  // Same need already remembered and no row on the list: nothing to do.
  const stayed = planAutoGrocery({ shortages, rows: [], memory: { chicken: '200|g|1' } });
  assert.deepEqual(stayed, { adds: [], puts: [], memory: { chicken: '200|g|1' }, changed: false });

  // Open manual row with the same ingredient: no add, no put.
  const manual = planAutoGrocery({ shortages, rows: [{ id: 3, name: 'Chicken', qty: 100, unit: 'g', checked: 0 }], memory: {} });
  assert.deepEqual(manual.adds, []);
  assert.deepEqual(manual.puts, []);
  assert.equal(manual.changed, true, 'memory was recorded for the new need');

  // Need with no items: memory is cleared.
  assert.deepEqual(planAutoGrocery({ shortages: [], rows, memory: { chicken: '200|g|1' } }), { adds: [], puts: [], memory: {}, changed: true });
});

test('plural leaves and similar words normalise to one key', () => {
  assert.equal(nk('Bay leaves'), 'bay leaf');
  assert.equal(nk('Bay leaf'), 'bay leaf');
  assert.equal(nk('Curry leaves'), nk('Curry leaf'));
  assert.equal(nk('Curry leaves'), 'curry leaf');
  assert.equal(nk('loaves'), 'loaf');
  assert.equal(nk('knives'), 'knife');
  assert.equal(nk('cloves'), 'clove', 'cloves is not turned into clof');
  assert.equal(nk('olives'), 'olive');
});

test('D4: a bad forecast value cannot widen the shortage window', async t => {
  reset(); t.after(reset);
  const far = new Date(Date.now() + 60 * 864e5).toLocaleDateString('sv');
  const store = makeStore({ recipes: [recipe()], mealPlans: [plan({ date: far })], pantryItems: [] });
  for (const bad of [NaN, Infinity, -Infinity, 'soon']) {
    const out = await run(store, bad);
    assert.equal(out.length, 0, `forecast ${String(bad)} falls back to 24 hours`);
    assert.deepEqual(store.groceryList.rows, []);
  }
  // A wide explicit forecast still sees the plan.
  const wide = await run(store, 24 * 60);
  assert.equal(wide.length, 2);
});

test('D4: invalid ingredient and pantry quantities are skipped instead of poisoning the total', async t => {
  reset(); t.after(reset);
  const dal = { id: 2, name: 'Dal', servings: 2, steps: [], ingredients: [{ name: 'Toor dal', qty: undefined, unit: 'g' }, { name: 'Toor dal', qty: 50, unit: 'g' }, { name: 'Cumin', qty: '1,5', unit: 'tsp' }, { name: 'Salt', qty: -3, unit: 'g' }] };
  const store = makeStore({ recipes: [dal], mealPlans: [plan({ recipeId: 2 })], pantryItems: [{ id: 21, name: 'Toor dal', qty: 'abc', unit: 'g' }] });
  const out = await run(store);
  assert.equal(out.length, 1, 'only the valid line counts');
  assert.equal(out[0].name, 'Toor dal');
  assert.equal(out[0].qty, 50);
  assert.ok(out.every(s => Number.isFinite(s.qty) && s.qty > 0 && Number.isFinite(s.packs)));
  assert.deepEqual(store.groceryList.rows.map(r => r.name), ['Toor dal']);
  assert.equal(store.groceryList.rows[0].qty, 50);
});
