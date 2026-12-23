// Regression tests for client sync: equal-stamp tie rules, settings tombstones, push switching,
// CSV formula safety and import caps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as cloud from '../cloud.js';
import { remoteBeats } from '../db.js';
import { csvField, toCSV, parseExport, readImportFile } from '../dataPort.js';
import { Device } from './helpers/clientDriver.mjs';
import { createEnv, Browser, signUp, signIn, row } from './helpers/localWorker.mjs';

const src = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: k => { m.delete(String(k)); },
    clear: () => { m.clear(); },
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size; }
  };
}

test('remoteBeats follows the Worker rule: newer wins, equal-stamp delete wins, puts tie-break on data', () => {
  const live = { id: 1, name: 'A', _u: 100 };
  assert.equal(remoteBeats({ u: 101, d: 0, v: { id: 1, name: 'B', _u: 101 } }, live, 0), true, 'newer put wins');
  assert.equal(remoteBeats({ u: 99, d: 0, v: { id: 1, name: 'B', _u: 99 } }, live, 0), false, 'older put loses');
  assert.equal(remoteBeats({ u: 100, d: 1, v: null }, live, 0), true, 'equal-stamp delete beats a live row');
  assert.equal(remoteBeats({ u: 99, d: 1, v: null }, live, 0), false, 'older delete loses to a newer row');
  assert.equal(remoteBeats({ u: 100, d: 0, v: { id: 1, name: 'B', _u: 100 } }, null, 100), false, 'equal-stamp put loses to a tombstone');
  assert.equal(remoteBeats({ u: 101, d: 0, v: { id: 1, name: 'B', _u: 101 } }, null, 100), true, 'newer put beats a tombstone');
  assert.equal(remoteBeats({ u: 100, d: 1, v: null }, null, 100), false, 'same delete twice is a no-op');
  assert.equal(remoteBeats({ u: 101, d: 1, v: null }, null, 100), true, 'newer delete beats a tombstone');

  const a = { id: 1, name: 'Alpha', _u: 50 };
  const lower = { u: 50, d: 0, v: { id: 1, name: 'Aardvark', _u: 50 } };
  const higher = { u: 50, d: 0, v: { id: 1, name: 'Zeta', _u: 50 } };
  assert.equal(remoteBeats(lower, a, 0), false, 'equal stamp lower data loses');
  assert.equal(remoteBeats(higher, a, 0), true, 'equal stamp higher data wins');
  assert.equal(remoteBeats({ u: 50, d: 0, v: { ...a } }, a, 0), false, 'same data is not rewritten');
});

test('Device.apply mirrors the rule for live rows, tombstones and settings', () => {
  const dev = new Device(null, { dev: 'dev-apply-00000000000' });
  const put = row('recipes', '701', { id: 701, name: 'Tie soup', text: '', ingredients: [], steps: [], servings: 2, _u: 7000 }, 7000);
  const del = row('recipes', '701', null, 7000, 1);
  assert.equal(dev.apply([put]), 1);
  assert.equal(dev.get('recipes', 701).name, 'Tie soup');
  assert.equal(dev.apply([del]), 1, 'equal-stamp delete removes the row');
  assert.equal(dev.get('recipes', 701), undefined);
  assert.equal(dev.tomb.recipes['701'], 7000, 'the delete leaves a tombstone');
  assert.equal(dev.apply([put]), 0, 'the same-stamp put cannot restore a deleted row');
  assert.equal(dev.get('recipes', 701), undefined);

  const local = dev.edit('recipes', 702, { name: 'Alpha', text: '', ingredients: [], steps: [], servings: 1 });
  const u = local._u;
  assert.equal(dev.apply([row('recipes', '702', { ...local, name: 'Aardvark' }, u)]), 0, 'lower equal-stamp data keeps the local row');
  assert.equal(dev.get('recipes', 702).name, 'Alpha');
  assert.equal(dev.apply([row('recipes', '702', { ...local, name: 'Zeta' }, u)]), 1, 'higher equal-stamp data replaces the local row');
  assert.equal(dev.get('recipes', 702).name, 'Zeta');

  dev.settings.set('packs', { key: 'packs', value: { rice: 1 }, _u: 5000 });
  assert.equal(dev.apply([{ t: 'settings', id: 'packs', u: 5000, d: 1, v: null }]), 1, 'equal-stamp settings delete wins');
  assert.equal(dev.settings.has('packs'), false);
  assert.equal(dev.tomb.settings.packs, 5000);
  assert.equal(dev.apply([{ t: 'settings', id: 'packs', u: 5000, d: 0, v: { key: 'packs', value: { rice: 2 }, _u: 5000 } }]), 0, 'equal-stamp settings put stays deleted');
  assert.equal(dev.settings.has('packs'), false);
});

test('the Worker keeps deletes over equal-stamp puts in both directions', async () => {
  const env = createEnv(), DB = env.DB;
  const A = new Browser(env, { ip: '203.0.113.71' }), B = new Browser(env, { ip: '203.0.113.72' });
  await signUp(A, 'tieuser');
  await signIn(B, 'tieuser');
  const X = Date.now();
  const put = row('recipes', '701', { id: 701, name: 'Tie soup', text: '', ingredients: [], steps: [], servings: 2, _u: X }, X);
  const del = row('recipes', '701', null, X, 1);
  let r = await A.raw('/sync', JSON.stringify({ dev: 'devA-tie-0000000000', since: 0, rows: [put] }));
  assert.equal(r.status, 200);
  r = await B.raw('/sync', JSON.stringify({ dev: 'devB-tie-0000000000', since: 0, rows: [del] }));
  assert.equal(r.status, 200);
  const get = id => DB.sqlite.prepare("SELECT u, del FROM sync_rows WHERE t='recipes' AND id=?").get(String(id));
  assert.equal(get(701).del, 1, 'equal-stamp delete replaces the put');
  assert.equal(get(701).u, X);
  r = await A.raw('/sync', JSON.stringify({ dev: 'devA-tie-0000000000', since: 0, rows: [put] }));
  assert.equal(r.status, 200);
  assert.equal(get(701).del, 1, 'an equal-stamp put does not bring the row back');
  assert.equal(get(701).u, X);

  // Delete first, then a put at the same stamp: the delete still wins.
  const Y = X + 1;
  r = await B.raw('/sync', JSON.stringify({ dev: 'devB-tie-0000000000', since: 0, rows: [row('recipes', '702', null, Y, 1)] }));
  assert.equal(r.status, 200);
  r = await A.raw('/sync', JSON.stringify({ dev: 'devA-tie-0000000000', since: 0, rows: [row('recipes', '702', { id: 702, name: 'Back', text: '', ingredients: [], steps: [], servings: 1, _u: Y }, Y)] }));
  assert.equal(r.status, 200);
  assert.equal(get(702).del, 1);
});

test('db.js uses a transaction marker, collects settings tombstones and flushes them on hide', () => {
  const db = src('db.js');
  assert.doesNotMatch(db, /\bquietly\b/, 'no module-global quiet wrapper');
  assert.doesNotMatch(db, /let quiet=/, 'no module-global quiet counter');
  assert.match(db, /const isRemoteTx=tx=>!!\(tx&&tx\._prepdRemote\)/);
  assert.match(db, /db\[t\]\.hook\('creating',\(pk,o,tx\)=>\{if\(isRemoteTx\(tx\)\)return;/);
  assert.match(db, /db\[t\]\.hook\('updating',\(m,pk,o,tx\)=>\{if\(isRemoteTx\(tx\)\)return;/);
  assert.match(db, /db\[t\]\.hook\('deleting',\(pk,o,tx\)=>\{if\(isRemoteTx\(tx\)\)return;/);
  assert.match(db, /db\.appSettings\.hook\('deleting',\(pk,o,tx\)=>\{if\(isRemoteTx\(tx\)\|\|bk\(pk\)\|\|LOCAL_SETTING\.test\(pk\)\)return;markGone\('settings',pk,nextStamp\(o&&o\._u\)\)/);
  assert.match(db, /for\(const t of \[\.\.\.TABLES,'settings'\]\)for\(const \[id,ts\] of Object\.entries\(tomb\[t\]\|\|{}\)\)/, 'full scans send settings tombstones');
  assert.match(db, /addEventListener\('pagehide',flushTomb\)/);
  assert.match(db, /document\.visibilityState==='hidden'\)flushTomb\(\)/);
  const apply = /export async function applyRemote\(rows\)\{[\s\S]*?\n\}/.exec(db)?.[0] || '';
  assert.match(apply, /await db\.transaction\('rw',\[\.\.\.TABLES\.map\(t=>db\[t\]\),db\.appSettings\],async tx=>\{\s*tx\._prepdRemote=true;/, 'applyRemote is one marked transaction');
  assert.match(apply, /remoteBeats\(r,st\.row,st\.tomb\)/, 'applyRemote uses the shared tie rule');
  assert.match(src('tests/helpers/clientDriver.mjs'), /import \{ nextStamp, cleanRow, remoteBeats, TABLES \} from '\.\.\/\.\.\/db\.js'/);
});

test('cloud switches push only after a successful sign-in and getProfile marks failures transient', async () => {
  const cloudSrc = src('cloud.js');
  assert.doesNotMatch(cloudSrc, /prepareSwitch/, 'no pre-auth push clearing');
  assert.doesNotMatch(cloudSrc, /pushAlreadyCleared/, 'no pre-cleared push assumption');
  assert.equal((cloudSrc.match(/clearPush\(true\)/g) || []).length, 1, 'server push removal only on explicit sign-out');
  assert.match(cloudSrc, /if\(prev&&prev\.toLowerCase\(\)!==name\.toLowerCase\(\)\)await clearAccountData\(\);/, 'old data clears only inside adopt');
  assert.match(cloudSrc, /catch\{return undefined\}/, 'getProfile fails as transient');

  const oldLS = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage({ prepd_owner: 'olduser', prepd_username: 'olduser' }), configurable: true, writable: true });
  const seen = [];
  globalThis.fetch = async url => {
    seen.push(String(url));
    return new Response(JSON.stringify({ error: 'Wrong username or password.' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    await assert.rejects(() => cloud.signIn('alice', 'password-123'), /Wrong username or password\./);
    assert.deepEqual(seen, ['/cloud/auth/signin'], 'a failed sign-in never calls /push/delete');
    assert.equal(globalThis.localStorage.getItem('prepd_owner'), 'olduser');
  } finally {
    globalThis.fetch = oldFetch;
    if (oldLS) Object.defineProperty(globalThis, 'localStorage', oldLS); else delete globalThis.localStorage;
  }

  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage({ prepd_username: 'alice', prepd_owner: 'alice' }), configurable: true, writable: true });
  try {
    assert.equal(await cloud.init(), true);
    const calls = [];
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body.key);
      if (body.key === 'missing') return new Response(JSON.stringify({ p: null }), { status: 200 });
      if (body.key === 'found') return new Response(JSON.stringify({ p: { pc: 120, d: null } }), { status: 200 });
      if (body.key === 'broken') return new Response(JSON.stringify({ error: 'Nope' }), { status: 500 });
      throw new Error('offline');
    };
    assert.equal(await cloud.getProfile('missing'), null, 'server-confirmed missing profile is definitive');
    assert.deepEqual(await cloud.getProfile('found'), { pc: 120, d: null, src: 'cloud' });
    assert.equal(await cloud.getProfile('broken'), undefined, 'HTTP failure is transient');
    assert.equal(await cloud.getProfile('offline'), undefined, 'network failure is transient');
  } finally {
    globalThis.fetch = oldFetch;
    if (oldLS) Object.defineProperty(globalThis, 'localStorage', oldLS); else delete globalThis.localStorage;
  }
});

test('CSV export neutralises formula cells but keeps numbers and normal text unchanged', () => {
  assert.equal(csvField('=1+1'), "'=1+1");
  assert.equal(csvField('+SUM(A1)'), "'+SUM(A1)");
  assert.equal(csvField('-cmd'), "'-cmd");
  assert.equal(csvField('@import'), "'@import");
  assert.equal(csvField('\tTab'), "'\tTab");
  assert.equal(csvField('\rCR'), '"\'\rCR"', 'carriage return is prefixed and quoted');
  assert.equal(csvField(-5), '-5', 'numbers stay numeric');
  assert.equal(csvField(500), '500');
  assert.equal(csvField('Milk'), 'Milk');
  assert.equal(csvField('a,b'), '"a,b"');
  assert.equal(csvField(''), '');

  const data = {
    exportedAt: '2026-12-22T10:00:00.000Z',
    recipes: [
      { name: '=1+1', servings: 1, text: '', ingredients: '', steps: [] },
      { name: 'Pasta, "red"', servings: 2, text: '', ingredients: '', steps: [] }
    ],
    meals: [],
    pantry: [{ name: '+cmd', qty: 500, unit: 'g', capacity: 500, category: '', expiry: '', loc: 'pantry', bought: '' }]
  };
  const csv = toCSV(data);
  assert.ok(csv.includes("\r\nrecipe,,,,,,'=1+1,,,,,,,,1,,\r\n"), 'recipe name gets a leading apostrophe');
  assert.ok(csv.includes('"Pasta, ""red"""'), 'normal quoting still works');
  assert.ok(csv.includes("\r\npantry,,,,,,'+cmd,500,g,500,,,pantry,,,,\r\n"), 'pantry text gets a prefix and qty stays numeric');
  assert.ok(!/,=1\+1|,\+cmd/.test(csv), 'no text cell starts with a bare formula trigger');
  const back = parseExport(csv);
  assert.deepEqual(back.recipes.map(r => r.name), ['=1+1', 'Pasta, "red"'], 'the formula guard is removed on import');
  assert.equal(back.pantry[0].name, '+cmd');
  assert.equal(back.pantry[0].qty, 500);
  const plain = parseExport("record,date,slot,meal\nmeal,2026-12-22,dinner,'Milk\n");
  assert.equal(plain.meals[0].recipe, "'Milk", 'an ordinary leading apostrophe is kept');
  assert.match(src('dataPort.js'), /typeof v === 'string' && \/\^\[=\+\\-@\\t\\r\]\/\.test\(s\)/);
});

test('readImportFile stops reading oversized files before buffering them', async () => {
  const small = new Blob(['Prepd export\n[meal plan]\n']);
  assert.match(await readImportFile(small), /Prepd export/);
  const big = new Blob(['x'.repeat(200)]);
  await assert.rejects(() => readImportFile(big, 100), /too large/i);
  // Files without stream() still use the text fallback and the same cap.
  await assert.rejects(() => readImportFile({ text: async () => 'y'.repeat(150) }, 100), /too large/i);
  assert.equal(await readImportFile({ text: async () => 'ok' }, 100), 'ok');
  assert.match(src('app.js'), /parseExport\(await readImportFile\(f\)\)/);
});

test('parseExport rejects files over the size and row caps', () => {
  assert.throws(() => parseExport('Prepd export\n' + 'x'.repeat(10_000_000)), /too large/i);
  const csv = 'record,date\n' + 'meal,2026-12-22\n'.repeat(50002);
  assert.throws(() => parseExport(csv), /too large/i);
  const text = 'Prepd export\n[meal plan]\ndate | slot | meal | portions | logged\n' + '2026-12-22 | dinner | Eggs | 1 | 0\n'.repeat(50001);
  assert.throws(() => parseExport(text), /too large/i);
  // A small valid file under the caps still parses.
  assert.equal(parseExport('record,date\nmeal,2026-12-22\n').meals.length, 0, 'header with no rows is valid');
});
