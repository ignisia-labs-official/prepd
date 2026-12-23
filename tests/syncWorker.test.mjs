// End-to-end sync tests against the real Worker handler and a local SQLite copy of D1 (in memory).
// Each test signs up real test accounts on that local copy; nothing here touches production.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEnv, Browser, signUp, signIn, row, recipe, sleep } from './helpers/localWorker.mjs';
import { Device } from './helpers/clientDriver.mjs';
import { planPush, losesTo, ROW_LIMIT, CHUNK_ROWS } from '../cloud.js';
import { cleanRow, nextStamp, TABLES } from '../db.js';

const src = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('signed-in devices push and pull rows through the Worker and D1', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.1' }), B = new Browser(env, { ip: '203.0.113.2' });
  await signUp(A, 'alice');
  const devA = new Device(A, { dev: 'devA-aaaaaaaaaaaaaaaa' });
  devA.edit('recipes', 101, { name: 'Soup', text: '2 cups water', ingredients: [], steps: ['Boil'], servings: 2 });
  devA.edit('pantryItems', 201, { name: 'Rice', qty: 2, unit: 'kg', capacity: 2, loc: 'pantry', expiry: '' });
  devA.edit('mealPlans', 301, { date: '2026-12-23', slot: 'dinner', recipeId: 101, portions: 1, logged: 0 });
  const res = await devA.sync();
  assert.equal(res.pushed, 3);
  assert.equal(res.pulled, 0);
  assert.ok(devA.state.lastOk > 0, 'last sync time is saved');
  assert.deepEqual(devA.state.conf, undefined);
  assert.equal(DB.rowCount('sync_rows'), 3);

  await signIn(B, 'alice');
  const devB = new Device(B, { dev: 'devB-bbbbbbbbbbbbbbbb' });
  const pull = await devB.sync();
  assert.equal(pull.pulled, 3);
  assert.equal(devB.get('recipes', 101).name, 'Soup');
  assert.deepEqual(devB.get('recipes', 101).steps, ['Boil']);
  assert.equal(devB.get('pantryItems', 201).qty, 2);
  assert.equal(devB.get('mealPlans', 301).recipeId, 101);
  assert.equal(await devA.sync().then(r => r.pulled), 0, 'own rows are not echoed back');
});

test('a row over the Worker item cap is left out and reported, and smaller rows still sync', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.3' }), B = new Browser(env, { ip: '203.0.113.4' });
  await signUp(A, 'alice2');
  const devA = new Device(A, { dev: 'devA-aaaaaaaaaaaaaaaa' });
  const huge = { name: 'Big stew', text: 'x'.repeat(140000), ingredients: [], steps: [], servings: 2 };
  assert.ok(JSON.stringify({ ...huge, id: 302, _u: 1 }).length > ROW_LIMIT);
  devA.edit('recipes', 302, huge);
  devA.edit('recipes', 303, { name: 'Small soup', text: 'water', ingredients: [], steps: [], servings: 2 });
  const res = await devA.sync();
  assert.equal(res.pushed, 1, 'the small row is uploaded');
  assert.deepEqual(devA.state.big, ['Big stew'], 'the big row is reported, not hidden');
  assert.ok(devA.state.lastOk > 0, 'the rest of the sync still succeeds');
  assert.equal(devA.get('recipes', 302).name, 'Big stew', 'the big row stays on this device');
  assert.equal(DB.rowCount('sync_rows'), 1);

  // The Worker still refuses a raw oversized push with 413. The old client sent it again and again, so
  // every sync for that device failed at the same chunk.
  const raw = await A.raw('/sync', JSON.stringify({ dev: 'devA-aaaaaaaaaaaaaaaa', since: 0, rows: [row('recipes', '304', { name: 'Huge', text: 'x'.repeat(140000) }, Date.now())] }));
  assert.equal(raw.status, 413);
  assert.match(raw.json.error, /too large/i);

  // A later edit still syncs; the oversized item never blocks the queue.
  devA.edit('recipes', 305, { name: 'Later row', text: '', ingredients: [], steps: [], servings: 1 });
  const res2 = await devA.sync();
  assert.equal(res2.pushed, 1);
  assert.deepEqual(devA.state.big, ['Big stew']);

  await signIn(B, 'alice2');
  const devB = new Device(B, { dev: 'devB-bbbbbbbbbbbbbbbb' });
  const pull = await devB.sync();
  assert.equal(pull.pulled, 2);
  assert.equal(devB.get('recipes', 303).name, 'Small soup');
  assert.equal(devB.get('recipes', 305).name, 'Later row');
  assert.equal(devB.get('recipes', 302), undefined);
  assert.equal(cleanRow({ t: 'recipes', id: '302', u: Date.now(), d: 0, v: { ...huge, id: 302 } }), null, 'pull validation rejects rows over the cap');
});

test('an upload that hits the write rate limit resumes and finishes instead of starting over', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.5' });
  await signUp(A, 'carol');
  const dev = new Device(A, { dev: 'devC-cccccccccccccccc' });
  const total = 15200;
  for (let i = 1; i <= total; i++) dev.edit('nutritionLogs', i, { date: '2026-12-01', name: 'Meal ' + i, calories: 100, protein: 1, carbs: 1, fat: 1 });

  const realNow = Date.now; let shift = 0;
  Date.now = () => realNow() + shift;
  try {
    await assert.rejects(() => dev.sync(), /Too many requests/i);
    const firstRun = DB.rowCount('sync_rows');
    assert.equal(firstRun, 30 * CHUNK_ROWS, '30 write requests landed before the 429');
    assert.ok(dev.state.push > 0, 'push cursor saved, so progress is not lost');
    assert.equal(dev.state.lastOk, undefined, 'a rate-limited run is not recorded as a success');
    assert.equal(dev.collect(dev.state.push, dev.state.pushAt).rows.length, total - firstRun, 'only the unsent rows remain');

    shift += 61000; // next rate-limit window
    const res = await dev.sync();
    assert.equal(res.pushed, total - firstRun);
    assert.equal(DB.rowCount('sync_rows'), total);
    assert.ok(dev.state.lastOk > 0);
    assert.equal(dev.state.pushAt, undefined);
    const again = await dev.sync();
    assert.equal(again.pushed, 0, 'nothing is sent again after completion');
  } finally { Date.now = realNow; }
});

test('a newer edit from another device is reported as a conflict, not silently applied', async () => {
  const env = createEnv();
  const A = new Browser(env, { ip: '203.0.113.6' }), B = new Browser(env, { ip: '203.0.113.7' });
  await signUp(A, 'dana');
  const devA = new Device(A, { dev: 'devA-aaaaaaaaaaaaaaaa' });
  devA.edit('recipes', 101, { name: 'Soup', text: '', ingredients: [], steps: [], servings: 2 });
  await devA.sync();
  await signIn(B, 'dana');
  const devB = new Device(B, { dev: 'devB-bbbbbbbbbbbbbbbb' });
  await devB.sync();

  devA.edit('recipes', 101, { name: 'Soup from A', text: '', ingredients: [], steps: [], servings: 2 }); // offline edit on A
  await sleep(5);
  devB.edit('recipes', 101, { name: 'Soup from B', text: '', ingredients: [], steps: [], servings: 2 }); // newer edit on B
  await devB.sync();

  const res = await devA.sync();
  assert.equal(res.pulled, 1);
  assert.deepEqual(devA.state.conf, [{ name: 'Soup from B', del: 0 }], 'A is told its edit was replaced');
  assert.equal(devA.get('recipes', 101).name, 'Soup from B', 'the newer copy is kept');
  const clean = await devB.sync();
  assert.equal(clean.pulled, 0);
  assert.equal(devB.state.conf, undefined, 'B is not told about a conflict it did not have');
  const noLoop = await devA.sync();
  assert.equal(noLoop.pushed + noLoop.pulled, 0, 'the losing row is not resent forever');
});

test('an offline delete that loses to a newer edit is reported and the row comes back', async () => {
  const env = createEnv();
  const A = new Browser(env, { ip: '203.0.113.8' }), B = new Browser(env, { ip: '203.0.113.9' });
  await signUp(A, 'erin');
  const devA = new Device(A, { dev: 'devA-aaaaaaaaaaaaaaaa' });
  devA.edit('recipes', 201, { name: 'Stew', text: '', ingredients: [], steps: [], servings: 2 });
  await devA.sync();
  await signIn(B, 'erin');
  const devB = new Device(B, { dev: 'devB-bbbbbbbbbbbbbbbb' });
  await devB.sync();

  devA.remove('recipes', 201); // offline delete on A, older
  await sleep(5);
  devB.edit('recipes', 201, { name: 'Stew from B', text: '', ingredients: [], steps: [], servings: 2 }); // newer edit on B
  await devB.sync();

  const res = await devA.sync();
  assert.equal(res.pulled, 1);
  assert.deepEqual(devA.state.conf, [{ name: 'Stew from B', del: 0 }]);
  assert.equal(devA.get('recipes', 201)?.name, 'Stew from B', 'the newer row is restored on A');

  // Now the other way round: B deletes, A edits later.
  devB.remove('recipes', 201);
  await sleep(5);
  devA.edit('recipes', 201, { name: 'Stew from A', text: '', ingredients: [], steps: [], servings: 2 });
  await devA.sync();
  const resB = await devB.sync();
  assert.equal(resB.pulled, 1);
  assert.deepEqual(devB.state.conf, [{ name: 'Stew from A', del: 0 }], 'B is told its delete lost');
  assert.equal(devB.get('recipes', 201)?.name, 'Stew from A');
});

test('an edit made after pulling a fast-clock row still wins over it', async () => {
  const env = createEnv();
  const A = new Browser(env, { ip: '203.0.113.10' }), B = new Browser(env, { ip: '203.0.113.11' });
  await signUp(A, 'frank');
  const devA = new Device(A, { dev: 'devA-aaaaaaaaaaaaaaaa' });
  devA.edit('recipes', 401, { name: 'Cake', text: '', ingredients: [], steps: [], servings: 2 });
  await devA.sync();
  await signIn(B, 'frank');
  const devB = new Device(B, { dev: 'devB-bbbbbbbbbbbbbbbb' });
  await devB.sync();

  // Device B has a clock one hour ahead. Its edit is stored with a future timestamp.
  const fast = devB.get('recipes', 401);
  fast.name = 'Cake from fast clock'; fast._u = Date.now() + 3600000;
  devB.dirty.set('recipes|401', Date.now());
  await devB.sync();

  // Device A pulls the future row, then edits it. The edit must get a timestamp newer than the row it saw.
  await devA.sync();
  const seen = devA.get('recipes', 401);
  assert.equal(seen.name, 'Cake from fast clock');
  assert.ok(seen._u > Date.now(), 'future timestamp stored locally');
  const edited = devA.edit('recipes', 401, { name: 'Cake from A after', text: '', ingredients: [], steps: [], servings: 2 });
  assert.ok(edited._u > seen._u, 'edit stamp is newer than the copy this device saw');
  const res = await devA.sync();
  assert.equal(res.pushed, 1);
  assert.equal(res.conflicts.length, 0);
  await devB.sync();
  assert.equal(devB.get('recipes', 401).name, 'Cake from A after', 'the newer real edit wins');
  assert.equal(devB.state.conf, undefined);
});

test('the Worker keeps the row with the newer edit time when an older copy is pushed', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.12' });
  await signUp(A, 'gina');
  const t = Date.now();
  let r = await A.raw('/sync', JSON.stringify({ dev: 'devA-aaaaaaaaaaaaaaaa', since: 0, rows: [row('recipes', '501', { name: 'Newer', text: '', ingredients: [], steps: [], servings: 2 }, t)] }));
  assert.equal(r.status, 200);
  r = await A.raw('/sync', JSON.stringify({ dev: 'devB-bbbbbbbbbbbbbbbb', since: 0, rows: [row('recipes', '501', { name: 'Older', text: '', ingredients: [], steps: [], servings: 2 }, t - 1000)] }));
  assert.equal(r.status, 200);
  const stored = DB.sqlite.prepare("SELECT u, data FROM sync_rows WHERE t='recipes' AND id='501'").get();
  assert.equal(stored.u, t);
  assert.equal(JSON.parse(stored.data).name, 'Newer');
});

test('the oldest session is signed out after ten newer sign-ins and gets 401', async () => {
  // Auth rate limiting is stubbed here so eleven sign-ins can run quickly; write and api limits stay real.
  const env = createEnv({ RL_AUTH: { limit: async () => ({ success: true }) } });
  const first = new Browser(env, { ip: '203.0.113.13' });
  await signUp(first, 'helen');
  let last = null;
  for (let i = 0; i < 10; i++) { last = new Browser(env, { ip: '198.51.100.' + (i + 1) }); await signIn(last, 'helen'); }
  assert.equal(env.DB.rowCount('sessions'), 10);
  const r = await first.call('/sync', { dev: 'dev-old-000000000000', since: 0, rows: [] });
  assert.equal(r.status, 401);
  assert.equal(r.json.error, 'Sign in first.');
  const ok = await last.call('/sync', { dev: 'dev-new-000000000000', since: 0, rows: [] });
  assert.equal(ok.status, 200);
  const dead = await new Browser(env, { ip: '203.0.113.14', cookie: 'not-a-real-session-cookie-value' }).call('/sync', { dev: 'dev-x-0000000000000000', since: 0, rows: [] });
  assert.equal(dead.status, 401);
});

test('family members share rows through the same sync endpoint', async () => {
  const env = createEnv();
  const A = new Browser(env, { ip: '203.0.113.15' }), B = new Browser(env, { ip: '203.0.113.16' });
  await signUp(A, 'ivan');
  assert.equal((await A.call('/family/create', { name: 'Home' })).status, 200);
  const made = await A.call('/family/code/create', {});
  assert.equal(made.status, 200);
  await signUp(B, 'judy');
  assert.equal((await B.call('/family/code/join', { code: made.json.code })).status, 200);

  const devA = new Device(A, { dev: 'devA-aaaaaaaaaaaaaaaa' }), devB = new Device(B, { dev: 'devB-bbbbbbbbbbbbbbbb' });
  devA.edit('recipes', 601, { name: 'Family soup', text: '', ingredients: [], steps: [], servings: 2 });
  devA.edit('nutritionLogs', 602, { date: '2026-12-23', name: 'Private log', calories: 100 });
  await devA.sync();

  const pulled = await devB.sync();
  assert.equal(pulled.pulled, 1, 'only shared tables cross the family');
  assert.equal(devB.get('recipes', 601).name, 'Family soup');
  assert.equal(devB.get('nutritionLogs', 602), undefined);

  devB.edit('groceryList', 603, { name: 'Milk', qty: 1, unit: 'l', checked: 0, listId: 'default' });
  await devB.sync();
  await devA.sync();
  assert.equal(devA.get('groceryList', 603).name, 'Milk');
});

test('client upload planning, row validation and edit stamps behave as the Worker expects', () => {
  const t = Date.now();
  const small = row('recipes', '1', { name: 'A', text: '', id: 1 }, t), big = row('recipes', '2', { name: 'B', text: 'x'.repeat(ROW_LIMIT), id: 2 }, t + 1), del = row('recipes', '3', null, t + 2, 1);
  const { chunks, big: bigRows } = planPush([small, big, del]);
  assert.equal(bigRows.length, 1);
  assert.equal(bigRows[0].name, 'B');
  assert.equal(chunks.flat().length, 2, 'an oversized row never goes into a chunk');
  assert.equal(chunks.flat()[0].id, '1', 'oldest row first');
  assert.ok(JSON.stringify(small.v).length <= ROW_LIMIT && JSON.stringify(big.v).length > ROW_LIMIT);
  assert.equal(planPush(Array.from({ length: CHUNK_ROWS + 1 }, (_, i) => row('recipes', String(i + 1), { name: 'R' + i, id: i + 1 }, t + i))).chunks.length, 2, 'chunks stay within the Worker row limit');

  assert.equal(losesTo({ u: 10, v: { name: 'A' } }, { u: 11, d: 0, v: '{"name":"B"}' }), true, 'newer remote edit wins');
  assert.equal(losesTo({ u: 11, v: { name: 'A' } }, { u: 10, d: 0, v: '{"name":"B"}' }), false, 'newer local edit wins');
  assert.equal(losesTo({ u: 10, v: { name: 'A' } }, { u: 10, d: 0, v: '{"name":"A"}' }), false, 'same row is not a conflict');
  assert.equal(losesTo({ u: 10, v: { name: 'A' } }, { u: 10, d: 0, v: '{"name":"B"}' }), true, 'tie with different data is a conflict');
  assert.equal(losesTo({ u: 10, d: 1, v: null }, { u: 11, d: 0, v: '{"name":"B"}' }), true, 'remote edit beats an older delete');
  assert.equal(losesTo({ u: 12, d: 1, v: null }, { u: 11, d: 0, v: '{"name":"B"}' }), false, 'newer delete keeps winning');

  const now = Date.now();
  assert.ok(nextStamp(now + 3600000) === now + 3600000 + 1, 'an edit is newer than a future copy this device saw');
  assert.ok(nextStamp(undefined) >= now);

  assert.equal(cleanRow({ t: 'recipes', id: '101', u: t, d: 0, v: { id: 101, name: 'Soup', text: 'water', ingredients: [{ name: 'Water', qty: 1, unit: 'cup' }], steps: ['Boil'], servings: 2, _u: t } }).v.name, 'Soup');
  assert.equal(cleanRow({ t: 'pantryItems', id: '201', u: t, d: 0, v: { id: 201, name: 'Rice', qty: 2, unit: 'kg', _u: t } }).v.name, 'Rice');
  assert.equal(cleanRow({ t: 'mealPlans', id: '301', u: t, d: 0, v: { id: 301, date: '2026-12-23', slot: 'dinner', recipeId: 101, _u: t } }).v.date, '2026-12-23');
  assert.equal(cleanRow({ t: 'mealPlans', id: '302', u: t, d: 0, v: { id: 302, date: 'tomorrow', recipeId: 101 } }), null, 'bad plan date is rejected');
  assert.equal(cleanRow({ t: 'groceryList', id: '401', u: t, d: 0, v: { id: 401, name: 'Milk', qty: 1, unit: 'l', checked: 0, _u: t } }).v.name, 'Milk');
  assert.equal(cleanRow({ t: 'nutritionLogs', id: '501', u: t, d: 0, v: { id: 501, date: '2026-12-23', name: 'Lunch', calories: 300, _u: t } }).v.name, 'Lunch');
  assert.equal(cleanRow({ t: 'settings', id: 'packs', u: t, d: 0, v: { key: 'packs', value: { rice: { n: 1, size: 1, unit: 'kg' } }, _u: t } }).v.key, 'packs');
  assert.equal(cleanRow({ t: 'settings', id: 'device_activeList', u: t, d: 0, v: { key: 'device_activeList', value: 'x' } }), null, 'local-only settings never sync');
  assert.equal(cleanRow({ t: 'recipes', id: '101', u: t, d: 1, v: null }).d, 1, 'tombstones pass');
  assert.deepEqual(TABLES, ['pantryItems', 'recipes', 'mealPlans', 'nutritionLogs', 'groceryList']);
});

test('sync state, retry, conflict notice and waiting for slow sync are wired into the app', () => {
  const cloud = src('cloud.js'), db = src('db.js'), app = src('app.js'), sw = src('sw.js');
  assert.match(cloud, /export async function syncLoop\(/);
  assert.match(cloud, /export function planPush\(/);
  assert.match(cloud, /export function losesTo\(/);
  assert.match(cloud, /export function applyNotes\(/);
  assert.match(cloud, /export function getStatus\(/);
  assert.match(cloud, /export function clearConflicts\(/);
  assert.match(cloud, /export const ROW_LIMIT=131072/);
  assert.match(cloud, /sessionEnded/);
  assert.match(cloud, /Your session ended\. Sign in again to keep syncing\./);
  assert.match(cloud, /lastOk=Date\.now\(\)/);
  assert.match(db, /nextStamp\(o&&o\._u\)/);
  assert.match(db, /commit:\(sent,keep\)=>\{/);
  assert.match(app, /Last synced/);
  assert.match(app, /Retry sync/);
  assert.match(app, /cloud\.clearConflicts\(\)/);
  assert.match(app, /syncToast\(r\)/);
  assert.match(app, /was changed on another device\. The newer change was kept\./);
  assert.match(app, /is too large to back up/);
  assert.doesNotMatch(app, /Retry connection/);
  assert.doesNotMatch(app, /Backed up automatically/);
  assert.ok(Number((/const V='sk-v(\d+)'/.exec(sw) || [])[1]) >= 74, 'service worker cache is bumped for the new client code');
});
