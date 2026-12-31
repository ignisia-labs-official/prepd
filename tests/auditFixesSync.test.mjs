// Regression tests for the sync and Worker audit fixes (area B/A/F):
// family shared-space resync (B1/B2), gzip envelope fallback (B3), legacy NULL-dev pull (B4),
// account-delete rate-limit cleanup (F5), rl pruning (F6/A2), unit_profiles key range (F7) and
// the 500-row request cap (F8). Everything runs against the local simulated Worker/D1 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as cloud from '../cloud.js';
import { encodeSyncBody, resyncState, SHARED_TABLES } from '../cloud.js';
import { MAX_COMPRESSED_CHARS } from '../worker/sync-gzip.js';
import { Device } from './helpers/clientDriver.mjs';
import { createEnv, Browser, signUp, signIn, row } from './helpers/localWorker.mjs';

const src = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

// Mirrors the two client additions in cloud.js/db.js on top of the shared Device model:
// a resync run sends every shared row and tombstone (and nothing private) and restarts the pull cursor.
class FamilyDevice extends Device {
  collect(since, at) {
    if (this.state.reshare !== 1) return super.collect(since, at);
    const full = super.collect(0, undefined);
    return { rows: full.rows.filter(r => SHARED_TABLES.includes(r.t)), commit: (sent, keep) => full.commit(sent, keep) };
  }
  async sync() {
    const reshare = this.state.reshare === 1;
    const res = await super.sync();
    if (reshare) delete this.state.reshare;
    return res;
  }
  resyncShared() { resyncState(this.state); return this.sync(); }
}

const storedRow = (DB, t, id) => DB.sqlite.prepare('SELECT user_id, del FROM sync_rows WHERE t=? AND id=?').get(t, String(id));
const syncedIds = rows => rows.map(r => r.id);

test('cloud and db wire shared-table resync and the gzip fallback (source contract)', async () => {
  const c = src('cloud.js'), d = src('db.js');
  assert.match(c, /export const SHARED_TABLES=\['recipes','pantryItems','mealPlans','groceryList'\]/);
  assert.match(c, /export function resyncState\(s\)\{s\.pull=0;s\.push=0;delete s\.pushAt;s\.reshare=1;return s\}/);
  assert.match(c, /export async function resyncShared\(\)/);
  assert.match(c, /collectDelta\(reshare\?0:s\.push,reshare\?undefined:s\.pushAt,reshare\?SHARED_TABLES:undefined\)/);
  assert.match(c, /if\(reshare\)delete s\.reshare;/);
  assert.match(c, /return env\.length>GZ_MAX\?raw:env;/, 'an oversized gzip envelope falls back to plain JSON');
  assert.match(c, /GZ_MAX=6e5/);
  assert.match(d, /export async function collectDelta\(since,at,onlyTables\)/);
  assert.match(d, /if\(full&&whole\)fullScan=false;/);
  assert.equal(await cloud.resyncShared(), 'off', 'signed out, resyncShared is a safe no-op');
});

test('creating or joining a family shares rows that existed before (B2)', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.51' }), B = new Browser(env, { ip: '203.0.113.52' });
  await signUp(A, 'fam_alice');
  await signUp(B, 'fam_bobby');
  const devA = new FamilyDevice(A, { dev: 'devA-fam-00000000000' }), devB = new FamilyDevice(B, { dev: 'devB-fam-00000000000' });

  // A has data before the family exists, including a private table that must never be shared.
  devA.edit('recipes', 101, { name: 'A pre-family soup', text: '', ingredients: [], steps: [], servings: 2 });
  devA.edit('pantryItems', 102, { name: 'A rice', qty: 2, unit: 'kg', capacity: 2, loc: 'pantry', expiry: '' });
  devA.edit('nutritionLogs', 601, { date: '2026-12-23', name: 'Private log', calories: 100 });
  await devA.sync();
  assert.equal((await A.call('/family/create', { name: 'Home' })).status, 200);
  await devA.resyncShared();

  // B has data before joining.
  devB.edit('recipes', 201, { name: 'B pre-join soup', text: '', ingredients: [], steps: [], servings: 2 });
  devB.edit('groceryList', 202, { name: 'B milk', qty: 1, unit: 'l', checked: 0, listId: 'main' });
  await devB.sync();
  const made = await A.call('/family/code/create', {});
  assert.equal((await B.call('/family/code/join', { code: made.json.code })).status, 200);
  await devB.resyncShared();
  await devA.sync();

  assert.equal(devB.get('recipes', 101)?.name, 'A pre-family soup', 'B sees the recipes A had before the family');
  assert.equal(devB.get('pantryItems', 102)?.qty, 2, 'B sees the pantry A had before the family');
  assert.equal(devA.get('recipes', 201)?.name, 'B pre-join soup', 'A sees the recipes B had before joining');
  assert.equal(devA.get('groceryList', 202)?.name, 'B milk', 'A sees the grocery B had before joining');
  assert.equal(devB.get('nutritionLogs', 601), undefined, 'private tables never cross the family');
  const famId = DB.sqlite.prepare("SELECT id FROM families WHERE name='Home'").get().id;
  const ownersOf = (t, id) => DB.sqlite.prepare('SELECT user_id FROM sync_rows WHERE t=? AND id=?').all(t, String(id)).map(r => r.user_id);
  for (const [t, id] of [['recipes', 101], ['pantryItems', 102], ['recipes', 201], ['groceryList', 202]]) {
    assert.ok(ownersOf(t, id).includes(famId), `${t} ${id} is stored in the family space`);
  }
  const priv = DB.sqlite.prepare("SELECT user_id FROM sync_rows WHERE t='nutritionLogs' AND id='601'").get();
  assert.notEqual(priv.user_id, famId, 'the private log stays in the owner account');
});

test('leaving a family keeps rows created in it for the member and carries deletions (B1)', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.61' }), B = new Browser(env, { ip: '203.0.113.62' });
  await signUp(A, 'leave_alice');
  await signUp(B, 'leave_bobby');
  const devA = new FamilyDevice(A, { dev: 'devA-lv-000000000000' }), devB = new FamilyDevice(B, { dev: 'devB-lv-000000000000' });
  const uidB = DB.sqlite.prepare("SELECT id FROM users WHERE uk='leave_bobby'").get().id;

  devB.edit('recipes', 201, { name: 'B pre-family soup', text: '', ingredients: [], steps: [], servings: 2 });
  devB.edit('groceryList', 202, { name: 'B milk', qty: 1, unit: 'l', checked: 0, listId: 'main' });
  await devB.sync();
  assert.equal((await A.call('/family/create', { name: 'Flat' })).status, 200);
  await devA.resyncShared();
  const made = await A.call('/family/code/create', {});
  assert.equal((await B.call('/family/code/join', { code: made.json.code })).status, 200);
  await devB.resyncShared();

  // B creates a row in the family and deletes a pre-family row while still in it.
  devB.edit('recipes', 301, { name: 'B in-family stew', text: '', ingredients: [], steps: [], servings: 2 });
  await devB.sync();
  devB.remove('recipes', 201);
  await devB.sync();
  const famId = DB.sqlite.prepare('SELECT id FROM families').get().id;
  assert.equal(storedRow(DB, 'recipes', 301).user_id, famId, 'in-family row lives under the family id');

  // B leaves while A stays. Without the resync these rows would exist only under the family id.
  assert.equal((await B.call('/family/leave')).status, 200);
  await devB.resyncShared();
  const owners = DB.sqlite.prepare("SELECT user_id FROM sync_rows WHERE t='recipes' AND id='301'").all().map(r => r.user_id);
  assert.ok(owners.includes(uidB), 'row 301 is copied into B own account on leave');
  assert.ok(owners.includes(famId), 'the family copy stays for A');
  await devA.sync();
  assert.equal(devA.get('recipes', 301)?.name, 'B in-family stew', 'A still has the family row');

  // A new device for B (reinstall or second device) gets the in-family row and the deletion.
  const B2 = new Browser(env, { ip: '203.0.113.63' });
  await signIn(B2, 'leave_bobby');
  const devB2 = new FamilyDevice(B2, { dev: 'devB2-lv-00000000000' });
  await devB2.sync();
  assert.equal(devB2.get('recipes', 301)?.name, 'B in-family stew', 'in-family row survives on a new device');
  assert.equal(devB2.get('recipes', 201), undefined, 'the pre-family row deleted in the family does not come back');
  assert.equal(devB2.get('groceryList', 202)?.name, 'B milk', 'other pre-family rows are kept');
  const tomb = DB.sqlite.prepare("SELECT del FROM sync_rows WHERE user_id=? AND t='recipes' AND id='201'").get(uidB);
  assert.equal(tomb?.del, 1, 'the tombstone is copied to the own space');
});

test('a poorly compressible multibyte chunk falls back to plain JSON instead of blocking sync (B3)', async () => {
  let seed = 42;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const text = n => { let t = ''; for (let i = 0; i < n; i++) t += String.fromCharCode(0x4E00 + Math.floor(rnd() * 0x5000)); return t; };
  const body = { dev: 'devM-aaaaaaaaaaaaaaaa', since: 0, rows: [0, 1, 2].map(i => row('recipes', 900 + i, { id: 900 + i, name: 'Recipe ' + i, text: text(120000), ingredients: [], steps: [], servings: 2 })) };

  // Scenario check: the greedy gzip envelope for this compliant chunk is over the Worker cap.
  const raw = JSON.stringify(body);
  const gz = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let bin = '';
  for (let i = 0; i < gz.length; i += 0x8000) bin += String.fromCharCode(...gz.subarray(i, i + 0x8000));
  assert.ok(btoa(bin).length > MAX_COMPRESSED_CHARS, 'the greedy gzip envelope would be rejected by the Worker');
  assert.ok(Buffer.byteLength(raw) < 1.5e6, 'the plain JSON body fits the Worker body cap');

  const enc = await encodeSyncBody(body);
  assert.equal(enc, raw, 'the oversized gzip envelope is replaced by the plain JSON body');
  assert.equal(JSON.parse(enc).__sync_gz, undefined);

  // Compressible bodies still use the gzip envelope.
  const gzBody = { dev: 'd', since: 0, rows: [row('recipes', 1, { id: 1, name: 'Soup', text: 'simmer '.repeat(4000), ingredients: [], steps: [], servings: 2 })] };
  const enc2 = await encodeSyncBody(gzBody);
  const env2 = JSON.parse(enc2);
  assert.equal(typeof env2.__sync_gz, 'string');
  assert.ok(env2.__sync_gz.length <= MAX_COMPRESSED_CHARS);
  assert.ok(enc2.length < JSON.stringify(gzBody).length);

  // End to end: the same chunk syncs through the Worker and leaves nothing dirty.
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.40' });
  await signUp(A, 'multibyte');
  const dev = new Device(A, { dev: 'devM-aaaaaaaaaaaaaaaa' });
  for (const r of body.rows) dev.edit(r.t, r.id, r.v);
  const res = await dev.sync();
  assert.equal(res.pushed, 3);
  assert.equal(dev.dirty.size, 0, 'no row is left stuck dirty');
  assert.equal(DB.rowCount('sync_rows'), 3);
  assert.ok(dev.state.lastOk > 0);
  const again = await dev.sync();
  assert.equal(again.pushed, 0, 'a second sync has nothing left to send');
});

test('legacy rows with a NULL dev column are pulled once by /sync (B4)', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.71' });
  await signUp(A, 'legacy_dev');
  const uid = DB.sqlite.prepare("SELECT id FROM users WHERE uk='legacy_dev'").get().id;
  const t = Date.now() * 1000;
  const ins = DB.sqlite.prepare('INSERT INTO sync_rows(user_id,t,id,u,del,data,st,dev) VALUES(?,?,?,?,0,?,?,?)');
  ins.run(uid, 'recipes', '801', t, JSON.stringify({ id: 801, name: 'Legacy row', text: '', ingredients: [], steps: [], servings: 2 }), t + 1, null);
  ins.run(uid, 'recipes', '802', t + 2, JSON.stringify({ id: 802, name: 'Own row', text: '', ingredients: [], steps: [], servings: 2 }), t + 3, 'devA-legacy-0000000000');

  assert.equal(syncedIds(await A.call('/sync', { dev: 'devA-legacy-0000000000', since: 0, rows: [] }).then(r => r.json.rows)).join(','), '801');
  const pulled = (await A.call('/sync', { dev: 'devB-legacy-0000000000', since: 0, rows: [] })).json.rows;
  assert.deepEqual(syncedIds(pulled).sort(), ['801', '802'], 'another device gets the legacy row too, while the pushing device does not get its own row back');
  const legacy = pulled.find(x => x.id === '801');
  const v = typeof legacy.v === 'string' ? JSON.parse(legacy.v) : legacy.v;
  assert.equal(v.name, 'Legacy row');
});

test('account deletion removes rate-limit rows that hold the username or user id (F5)', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.81' });
  await signUp(A, 'delete_me_user');
  const other = new Browser(env, { ip: '203.0.113.82' });
  assert.equal((await other.call('/auth/signin', { u: 'delete_me_user', p: 'wrong-password-1' })).status, 401);
  assert.equal((await other.call('/auth/recover', { u: 'delete_me_user', code: 'AAAAA-BBBBB', p: 'new-password-123' })).status, 401);
  assert.equal((await other.call('/auth/signin', { u: 'someone_else', p: 'wrong-password-1' })).status, 401);
  const uid = DB.sqlite.prepare("SELECT id FROM users WHERE uk='delete_me_user'").get().id;
  const ins = DB.sqlite.prepare('INSERT OR REPLACE INTO rl(k,n,w) VALUES(?,?,?)');
  const w = Math.floor(Date.now() / 6e4);
  for (const k of ['auth:' + uid, 'auth:pkr:delete_me_user', 'auth:pkv:credhash']) ins.run(k, 1, w);
  const mine = () => DB.sqlite.prepare("SELECT k FROM rl WHERE k LIKE '%delete_me_user%' OR k IN (?,?,?)").all('auth:' + uid, 'auth:rn:' + uid, 'auth:pkreg:' + uid).map(r => r.k);
  assert.ok(mine().length >= 4, 'rate-limit rows for the user exist before deletion');
  assert.equal((await A.call('/auth/delete', { p: 'test-password-123' })).status, 200);
  assert.deepEqual(mine(), [], 'username and user id rate-limit rows are removed on account deletion');
  assert.ok(DB.sqlite.prepare("SELECT 1 x FROM rl WHERE k='auth:u:someone_else'").get(), 'another user rate-limit row is untouched');
  assert.ok(DB.sqlite.prepare("SELECT 1 x FROM rl WHERE k='auth:u:delete_me_user'").get() === undefined);
  assert.ok(DB.sqlite.prepare("SELECT 1 x FROM rl WHERE k='auth:pkv:credhash'").get(), 'unrelated pkv rows survive');
});

test('old rl rows are pruned when a new window row is written while current rows stay (F6/A2)', async () => {
  const env = createEnv(), DB = env.DB;
  const w = Math.floor(Date.now() / 6e4);
  const ins = DB.sqlite.prepare('INSERT INTO rl(k,n,w) VALUES(?,?,?)');
  ins.run('auth:old:ip', 9, w - 100);
  ins.run('ch:oldhash', 1, w - 100);
  ins.run('auth:old:next', 9, w - 6);
  ins.run('auth:keep:ip', 2, w);
  ins.run('ch:livehash', 1, w + 10);
  const b = new Browser(env, { ip: '203.0.113.85' });
  assert.equal((await b.call('/auth/signin', { u: 'nobody_here', p: 'whatever-123' })).status, 401);
  assert.deepEqual(DB.sqlite.prepare("SELECT k FROM rl WHERE k IN ('auth:old:ip','ch:oldhash','auth:old:next')").all(), [], 'rows from old windows are pruned');
  assert.ok(DB.sqlite.prepare("SELECT 1 x FROM rl WHERE k='auth:keep:ip'").get(), 'a current window row stays');
  assert.ok(DB.sqlite.prepare("SELECT 1 x FROM rl WHERE k='ch:livehash'").get(), 'a live challenge row stays');
  assert.ok(DB.sqlite.prepare("SELECT 1 x FROM rl WHERE k='auth:u:nobody_here'").get(), 'the new rate-limit row is written');
});

test('unit_profiles count and delete use the exact user-id key range (F7)', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.91' }), B = new Browser(env, { ip: '203.0.113.92' });
  await signUp(A, 'range_alice');
  await signUp(B, 'range_bobby');
  const uidA = DB.sqlite.prepare("SELECT id FROM users WHERE uk='range_alice'").get().id;
  const uidB = DB.sqlite.prepare("SELECT id FROM users WHERE uk='range_bobby'").get().id;
  const ins = DB.sqlite.prepare('INSERT INTO unit_profiles(name_key,pc,d) VALUES(?,?,?)');
  for (let i = 0; i < 499; i++) ins.run(uidA + ':item' + i, 100, 1);
  // Neighbours of the ':' prefix that must not count toward A's rows.
  ins.run(uidA + '0:x', 100, 1);
  ins.run(uidA + ';x', 100, 1);
  for (let i = 0; i < 500; i++) ins.run(uidB + ':item' + i, 100, 1);

  assert.equal((await A.call('/profile/put', { key: 'new rice', pc: 120 })).status, 200, 'A has 499 rows, so one more fits');
  // 499 seeded rows + the one just saved = the 500-row cap; the two neighbour keys do not count.
  const full = await A.call('/profile/put', { key: 'over the cap', pc: 120 });
  assert.equal(full.status, 413, 'A is at the 500-row cap');
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) n FROM unit_profiles WHERE name_key>=?1||\':\' AND name_key<?1||\';\'').get(uidA).n, 500);

  assert.equal((await A.call('/auth/delete', { p: 'test-password-123' })).status, 200);
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) n FROM unit_profiles WHERE name_key>=?1||\':\' AND name_key<?1||\';\'').get(uidA).n, 0, 'all of A rows are deleted');
  assert.ok(DB.sqlite.prepare('SELECT 1 x FROM unit_profiles WHERE name_key=?').get(uidA + '0:x'), 'prefix neighbour uid0:x is not deleted');
  assert.ok(DB.sqlite.prepare('SELECT 1 x FROM unit_profiles WHERE name_key=?').get(uidA + ';x'), 'prefix neighbour uid;x is not deleted');
  assert.equal(DB.sqlite.prepare('SELECT COUNT(*) n FROM unit_profiles WHERE name_key>=?1||\':\' AND name_key<?1||\';\'').get(uidB).n, 500, 'B rows are untouched');

  const w = src('worker/index.js');
  assert.doesNotMatch(w, /substr\(name_key/, 'no full-scan substr predicate remains');
  assert.equal((w.match(/name_key>=\?1\|\|':' AND name_key<\?1\|\|';'/g) || []).length, 2, 'both count and delete use the index range');
});

test('/sync rejects more than 500 rows in one request instead of silently dropping them (F8)', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.95' });
  await signUp(A, 'rowcap_user');
  const t = Date.now();
  const rows = Array.from({ length: 501 }, (_, i) => row('recipes', String(9000 + i), { id: 9000 + i, name: 'R' + i, text: '', ingredients: [], steps: [], servings: 1 }, t + i));
  const bad = await A.raw('/sync', JSON.stringify({ dev: 'devA-cap-00000000000', since: 0, rows }));
  assert.equal(bad.status, 413);
  assert.match(bad.json.error, /too many rows/i);
  assert.equal(DB.rowCount('sync_rows'), 0, 'the rejected request writes nothing');
  const ok = await A.raw('/sync', JSON.stringify({ dev: 'devA-cap-00000000000', since: 0, rows: rows.slice(0, 500) }));
  assert.equal(ok.status, 200);
  assert.equal(DB.rowCount('sync_rows'), 500, 'a 500-row request is accepted in full');
  assert.equal(DB.sqlite.prepare("SELECT COUNT(*) n FROM sync_rows WHERE t='recipes' AND id='9000'").get().n, 1);
  assert.equal(DB.sqlite.prepare("SELECT COUNT(*) n FROM sync_rows WHERE t='recipes' AND id='9499'").get().n, 1);
});
