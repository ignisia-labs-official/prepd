// Regression tests for the client audit fixes (area B/C/D/E): atomic meal claim, double-submit guards,
// service worker landing guard, timer listener cleanup, RTL logical CSS, family resync wiring,
// untrusted grocery rows, safe isStaple, steps cleanup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { deductIngredientsFromPantry, stockInMany, restockFromGrocery, isStaple, setProfiles, setPrefs } from '../inventoryEngine.js';
import { today } from '../db.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const app = read('app.js');
const sw = read('sw.js');
const reset = () => { setProfiles({}); setPrefs({ packs: {}, staples: [] }) };

function memTable(rows, prefix) {
  let seq = 0;
  return {
    rows,
    async get(id) { const r = rows.find(x => x.id === id); return r ? { ...r } : undefined },
    async toArray() { return rows.map(r => ({ ...r })) },
    async bulkAdd(list) { for (const r of list) rows.push({ ...r, id: r.id ?? prefix + (++seq) }) },
    async bulkPut(list) { for (const r of list) { const i = rows.findIndex(x => x.id === r.id); if (i >= 0) rows[i] = { ...r }; else rows.push({ ...r, id: r.id ?? prefix + (++seq) }) } },
    async bulkDelete(ids) { for (const id of ids) { const i = rows.findIndex(x => x.id === id); if (i >= 0) rows.splice(i, 1) } },
    async update(id, patch) { const r = rows.find(x => x.id === id); if (!r) return 0; Object.assign(r, patch); return 1 },
    async delete(id) { const i = rows.findIndex(x => x.id === id); if (i >= 0) rows.splice(i, 1); return 1 },
    async add(row) { rows.push({ ...row }); return rows.length }
  };
}
// Like IndexedDB: readwrite transactions are serialised, so a second tap starts after the first finishes.
function makeStore(data) {
  const tables = {};
  for (const k of Object.keys(data)) tables[k] = memTable(data[k], k[0]);
  let lock = Promise.resolve();
  return {
    data, ...tables,
    transaction(mode, ...args) {
      const fn = args[args.length - 1];
      const p = lock.then(() => fn());
      lock = p.catch(() => {});
      return p;
    }
  };
}

test('E1: claiming a meal makes two taps deduct the pantry and log once', async t => {
  reset(); t.after(reset);
  const store = makeStore({
    recipes: [{ id: 1, name: 'Curry', servings: 2, ingredients: [{ name: 'Chicken', qty: 500, unit: 'g', macros: { calories: 800 } }] }],
    mealPlans: [{ id: 11, date: today(), slot: 'dinner', recipeId: 1, portions: 2, logged: 0 }],
    pantryItems: [{ id: 1, name: 'Chicken', qty: 1000, unit: 'g', capacity: 1000 }],
    nutritionLogs: [], groceryList: []
  });
  const [a, b] = await Promise.all([
    deductIngredientsFromPantry(1, 1, { store, planId: 11 }),
    deductIngredientsFromPantry(1, 1, { store, planId: 11 })
  ]);
  assert.equal(store.pantryItems.rows[0].qty, 500, 'pantry is deducted once');
  assert.equal(store.nutritionLogs.rows.length, 1, 'one nutrition log');
  assert.equal(store.mealPlans.rows[0].logged, 1);
  assert.equal([a, b].filter(r => r.alreadyLogged === true).length, 1, 'second tap sees the meal as logged');
  const again = await deductIngredientsFromPantry(1, 1, { store, planId: 11 });
  assert.equal(again.alreadyLogged, true);
  assert.deepEqual(again.missing, []);
  assert.equal(store.pantryItems.rows[0].qty, 500);
  assert.equal(store.nutritionLogs.rows.length, 1);
  // A logged plan row that is already 1 before any tap is not deducted either.
  store.mealPlans.rows.push({ id: 12, date: today(), slot: 'lunch', recipeId: 1, portions: 2, logged: 1 });
  const pre = await deductIngredientsFromPantry(1, 1, { store, planId: 12 });
  assert.equal(pre.alreadyLogged, true);
  assert.equal(store.pantryItems.rows[0].qty, 500);
  assert.equal(store.nutritionLogs.rows.length, 1);
});

test('E1: the I ate this handler is guarded and claims the plan row', () => {
  const at = app.indexOf("if (b.id === 'eat') {", app.indexOf('async function mealSheet'));
  assert.ok(at > 0);
  const end = app.indexOf("if (b.id === 'sv') {", at);
  const blk = app.slice(at, end);
  const guard = blk.indexOf("if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;");
  const firstAwait = blk.indexOf('await ');
  assert.ok(guard >= 0 && firstAwait > guard, 'busy guard runs before the first await');
  assert.match(blk, /deductIngredientsFromPantry\(r\.id, planScale\(p, r\), \{ planId: id \}\)/);
  assert.ok(!/db\.mealPlans\.update\(id, \{ logged: 1 \}\)/.test(blk), 'the claim replaces the separate update');
  assert.match(blk, /catch \(x\) \{ delete b\.dataset\.busy; b\.disabled = false;/);
  assert.ok(app.includes('deductIngredientsFromPantry(r.id, 1)'), 'the cook-now call site still uses the old signature');
});

test('E3: sheet actions guard against double taps before their first await', () => {
  const slice = (from, to) => { const a = app.indexOf(from); const b = app.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, `${from} .. ${to}`); return app.slice(a, b) };
  const before = (src, first, second, label) => {
    const i = src.indexOf(first), j = src.indexOf(second);
    assert.ok(i >= 0, `${label}: guard present`);
    assert.ok(j > i, `${label}: ${second} runs after the guard`);
  };
  const item = slice('function itemSheet', 'const amt = i =>');
  before(item, "if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;", 'await db.pantryItems.update', 'itemSheet add/save');
  assert.match(item, /catch \(x\) \{ delete b\.dataset\.busy; b\.disabled = false;/);

  const basicAdd = slice('async function basicAddSheet', 'async function basicMealSheet');
  before(basicAdd, "if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;", 'await db.recipes.add', 'basicAddSheet');
  assert.match(basicAdd, /catch \(x\) \{ delete b\.dataset\.busy; b\.disabled = false;/);

  const basicGro = slice('function basicGrocerySheet', 'async function addSheet');
  before(basicGro, "const btn = e.target.closest('#sv'); if (btn.dataset.busy) return; btn.dataset.busy = '1'; btn.disabled = true;", 'await db.groceryList.add', 'basicGrocerySheet');
  assert.match(basicGro, /catch \(x\) \{ delete btn\.dataset\.busy; btn\.disabled = false;/);

  const add = slice('async function addSheet', 'async function checkinSheet');
  const okAt = add.indexOf("if (b.id === 'ok') {");
  const okBlk = add.slice(okAt, add.indexOf("if (b.id === 'go') {", okAt));
  before(okBlk, "if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;", 'await learnCorr(items', 'addSheet check ingredients');
  assert.match(okBlk, /catch \(x\) \{ delete b\.dataset\.busy; b\.disabled = false;/);

  const pick = slice('function planPick', 'async function recipesSheet');
  before(pick, "if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;", 'plan(slot, r.id, pp)', 'planPick');

  const use = slice('async function useSheet', 'function bulkSheet');
  assert.ok(use.includes("if (b.dataset.plan) { if (b.dataset.busy) return; b.dataset.busy = '1'; sh.close(); sel = today(); plan(slot, +b.dataset.plan, 1) }"));

  const groStart = app.indexOf("if ('new' in d) {");
  const groBlk = app.slice(groStart, app.indexOf('async function healPantry', groStart));
  before(groBlk, "const btn = ev.target.closest('#sv'); if (btn.dataset.busy) return; btn.dataset.busy = '1'; btn.disabled = true;", 'await db.groceryList.add({ name, qty, unit: un', 'grocery add to list');
  assert.match(groBlk, /catch \(x\) \{ delete btn\.dataset\.busy; btn\.disabled = false;/);
});

test('E4: stepsSheet unsubscribes its timer listener when the sheet closes', () => {
  assert.match(app, /let off = \(\) => \{\};\n  const sh = sheet\(html\(\), \(\) => off\(\)\);/);
  assert.match(app, /off = timers\.onTick\(upd\); upd\(\);/);
  assert.ok(!app.includes('const off = timers.onTick(upd); upd();'));
});

test('E5: app RTL styles use logical properties', () => {
  for (const bad of ['padding-right:3rem', 'right:.3rem', 'padding-left:1.2rem', 'text-align:left']) assert.ok(!app.includes(bad), `no physical ${bad}`);
  for (const good of ['padding-inline-end:3rem', 'inset-inline-end:.3rem', 'padding-inline-start:1.2rem', 'text-align:start']) assert.ok(app.includes(good), `has ${good}`);
});

test('B1/B2: creating, joining and leaving a family resyncs the shared tables', () => {
  const line = (needle, extra) => {
    const l = app.split('\n').find(x => x.includes(needle) && (!extra || x.includes(extra)));
    assert.ok(l, `line with ${needle}`);
    return l;
  };
  for (const [needle, extra] of [["b.id === 'fmake'", ''], ["toast('Joined family')", ''], ["b.id === 'fleave'", '']]) {
    const l = line(needle, extra);
    assert.match(l, /await cloud\.resyncShared\?\.\(\); cloud\.sync\(\)/, `${needle} resyncs before sync`);
  }
});

test('D3: a tampered grocery row cannot write negative or NaN stock', async t => {
  reset(); t.after(reset);
  const store = makeStore({
    recipes: [], mealPlans: [], nutritionLogs: [],
    pantryItems: [{ id: 1, name: 'Paneer', qty: 500, unit: 'g', capacity: 500 }],
    groceryList: [
      { id: 1, name: 'Paneer', qty: 100, unit: 'g', packs: -3, pkg: { n: 'pack', size: 200, unit: 'g' } },
      { id: 2, name: 'Paneer', qty: 100, unit: 'g', packs: 'abc', pkg: { n: 'pack', size: 200, unit: 'g' } },
      { id: 3, name: 'Paneer', qty: 100, unit: 'g', packs: 0.2, pkg: { n: 'pack', size: 1000, unit: 'g' } },
      { id: 4, name: 'Paneer', qty: 'abc', unit: 'g' },
      { id: 5, name: 'Paneer', qty: 100, unit: 'g', packs: -2, pkg: { n: 'pack', size: -5, unit: 'g' } },
      { id: 6, name: 'Paneer', qty: 50, unit: 'g', food: false }
    ]
  });
  await stockInMany([{ name: 'Paneer', qty: -5, unit: 'g' }, { name: 'Paneer', qty: 'abc', unit: 'g' }, { name: '', qty: 100, unit: 'g' }], { store });
  assert.equal(store.pantryItems.rows[0].qty, 500, 'invalid stock-in entries are ignored');
  await restockFromGrocery(1, { store });
  assert.equal(store.pantryItems.rows[0].qty, 700, 'negative packs fall back to one whole pack');
  await restockFromGrocery(2, { store });
  assert.equal(store.pantryItems.rows[0].qty, 900, 'non-numeric packs fall back to one whole pack');
  await restockFromGrocery(3, { store });
  assert.equal(store.pantryItems.rows[0].qty, 1900, 'a fractional pack count credits one whole pack');
  await restockFromGrocery(4, { store });
  assert.equal(store.pantryItems.rows[0].qty, 1900, 'a row with no valid quantity adds nothing');
  await restockFromGrocery(5, { store });
  assert.equal(store.pantryItems.rows[0].qty, 2000, 'a bad pack falls back to the row quantity');
  assert.equal((await restockFromGrocery(6, { store })).pantry, false);
  assert.equal(store.pantryItems.rows[0].qty, 2000, 'non-food rows never touch the pantry');
  assert.equal(store.groceryList.rows.length, 0, 'checked-off rows are removed');
  assert.ok(store.pantryItems.rows.every(r => Number.isFinite(r.qty) && r.qty > 0 && Number.isFinite(r.capacity)));
});

test('D14: isStaple is safe for null and bare names', () => {
  reset();
  assert.equal(isStaple(null), false);
  assert.equal(isStaple(undefined), false);
  assert.equal(isStaple(''), false);
  assert.equal(isStaple('water'), true);
  assert.equal(isStaple('boiling water'), true);
  assert.equal(isStaple({ name: 'Water' }), true);
  assert.equal(isStaple({ name: 'Salt', staple: true }), true);
  assert.equal(isStaple('Paneer'), false);
});

const ORIGIN = 'https://go-prepd.vercel.app';
const html = body => {
  const r = new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  Object.defineProperty(r, 'type', { value: 'basic' });
  return r;
};
const loadSw = () => {
  const handlers = {}, cache = new Map(), puts = [], opened = [], focused = [], posted = [];
  const keyOf = k => typeof k === 'string' ? new URL(k, ORIGIN + '/').href : k.url;
  const storeApi = {
    async put(k, v) { cache.set(keyOf(k), v); puts.push(keyOf(k)) },
    async match(k) { return cache.get(keyOf(k)) }
  };
  const sandbox = {
    URL, URLSearchParams, Response, Headers, console,
    location: { origin: ORIGIN, href: ORIGIN + '/sw.js' },
    __clients: [],
    fetch: async () => new Response('', { status: 200 }),
    caches: { async open() { return storeApi }, async match(k) { return cache.get(keyOf(k)) }, async keys() { return [] }, async delete() { return true } },
  };
  sandbox.clients = {
    matchAll: async () => sandbox.__clients,
    openWindow: async u => { opened.push(u) },
    claim() {}
  };
  sandbox.self = sandbox;
  sandbox.addEventListener = (t, fn) => { handlers[t] = fn };
  sandbox.skipWaiting = () => {};
  vm.runInNewContext(sw, sandbox);
  return { handlers, sandbox, cache, puts, opened, focused, posted, storeApi };
};

test('C1/E2: localized landing pages and 404 never replace the cached app shell', async () => {
  const { handlers, sandbox, cache, storeApi } = loadSw();
  const runFetch = (url, mode, body) => {
    let responded = false, p;
    sandbox.fetch = async () => html(body);
    handlers.fetch({ request: { url, method: 'GET', mode }, respondWith(x) { responded = true; p = x } });
    return { responded, p };
  };
  // Seed the app shell from a normal app navigation.
  const home = runFetch(ORIGIN + '/', 'navigate', '<html>APP-SHELL</html>');
  assert.equal(home.responded, true);
  assert.equal(await (await home.p).text(), '<html>APP-SHELL</html>');
  assert.ok(cache.get(ORIGIN + '/index.html'), 'app shell cached under index.html');
  // Every localized landing page and 404 is left to the network and never cached as the shell.
  for (const path of ['/landing/', '/es/landing/', '/hi/landing/', '/zh/landing/', '/ar/landing/', '/fr/landing/', '/404.html']) {
    const r = runFetch(ORIGIN + path, 'navigate', `<html>LANDING ${path}</html>`);
    assert.equal(r.responded, false, `${path} bypasses the service worker`);
    const cached = cache.get(ORIGIN + '/index.html');
    const text = await cached.clone().text();
    assert.equal(text, '<html>APP-SHELL</html>', `${path} does not overwrite the app shell`);
  }
  // Other app routes still refresh the app shell copy.
  const recipes = runFetch(ORIGIN + '/recipes', 'navigate', '<html>APP-SHELL-2</html>');
  assert.equal(recipes.responded, true);
  assert.equal(await (await recipes.p).text(), '<html>APP-SHELL-2</html>');
  assert.equal(await cache.get(ORIGIN + '/index.html').clone().text(), '<html>APP-SHELL-2</html>');
  // Offline navigation still serves the app shell.
  sandbox.fetch = async () => { throw new Error('offline') };
  let offline;
  handlers.fetch({ request: { url: ORIGIN + '/', method: 'GET', mode: 'navigate' }, respondWith(x) { offline = x } });
  assert.equal(await (await offline).text(), '<html>APP-SHELL-2</html>');
});

test('E2: notificationclick never focuses a localized landing page window', async () => {
  const { handlers, sandbox, opened, focused, posted } = loadSw();
  const mk = (url, name) => ({ url, postMessage: m => posted.push({ name, ...m }), focus: async () => { focused.push(name); return {} } });
  const click = async url => {
    let p;
    handlers.notificationclick({ notification: { close() {}, data: { url } }, waitUntil: x => { p = x } });
    await p;
  };
  sandbox.__clients = [mk(ORIGIN + '/es/landing/', 'es-landing'), mk(ORIGIN + '/ar/landing/', 'ar-landing')];
  await click('/#grocery');
  assert.deepEqual(opened, ['/#grocery']);
  assert.deepEqual(focused, []);
  sandbox.__clients.push(mk(ORIGIN + '/', 'app'));
  opened.length = 0;
  await click('/#grocery');
  assert.deepEqual(opened, []);
  assert.deepEqual(focused, ['app']);
  assert.deepEqual(posted, [{ name: 'app', go: '/#grocery' }]);
});
