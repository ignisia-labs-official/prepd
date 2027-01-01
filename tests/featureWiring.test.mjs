import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('app wires export, cook now, grocery sections, cost estimate and family codes', () => {
  const app = read('app.js');
  assert.match(app, /from '\.\/dataPort\.js'/);
  assert.match(app, /exportText\(data\)/);
  assert.match(app, /exportCSV\(data\)/);
  assert.match(app, /exportICS\(data\)/);
  assert.match(app, /parseExport\(await readImportFile\(f\)\)/);
  assert.match(app, /applyImport\(db, data, \{ parse: parseIngredients \}\)/);
  assert.match(app, /Your data is yours\./);
  assert.match(app, /id="exptxt"/);
  assert.match(app, /id="expcsv"/);
  assert.match(app, /id="expics"/);
  assert.match(app, /id="impbtn"/);
  assert.match(app, /id="impfile"/);

  assert.match(app, /data-cooknow="1"/);
  assert.match(app, /findMakeable\(rs, ps, \{ norm: nk, staple: isStaple, convert: convertAmount \}\)/);
  assert.match(app, /deductIngredientsFromPantry\(r\.id, 1\)/);
  assert.match(app, /stepsSheet\(r, st\)/);
  assert.match(app, /else if \(d\.cooknow\) cookNowSheet\(\)/);

  assert.match(app, /groupBySection\(g, item => grocerySection\(item\)\)/);
  assert.match(app, /SECTION_LABELS\[gr\.section\]/);
  assert.match(app, /estimateWeekly\(g, prices\)/);
  assert.match(app, /This week: about \$\{formatEstimate\(est\.total\)\}/);
  assert.match(app, /An estimate from your own numbers, not store prices\./);
  assert.match(app, /if \(b\.id === 'prices'\) return priceSheet\(g\)/);
  assert.match(app, /Add a rough price for each item you buy\. Optional\./);

  assert.match(app, /cloud\.createFamilyCode\(\)/);
  assert.match(app, /cloud\.familyCodes\(\)/);
  assert.match(app, /cloud\.revokeFamilyCode\(/);
  assert.match(app, /cloud\.joinFamilyWithCode\(/);
  assert.match(app, /cloud\.familyJoinLink\(/);
  assert.ok(!app.includes('id="finv"'), 'username invite field is removed from the family sheet');
  assert.ok(!app.includes("id === 'fsend'"), 'username invite submit handler is removed');
  assert.ok(!app.includes('respondFamilyInvite'), 'legacy invite response is removed from the app');
  assert.ok(!app.includes('data-acc=') && !app.includes('data-dec='), 'pending invite buttons are removed');
  assert.ok(!app.includes('Invited by @'), 'pending invite copy is removed');
  assert.match(app, /Join with code/);
  assert.match(app, /Invite with a code/);
  assert.match(app, /Only the family owner can create invite codes\./);
});

test('worker keeps existing family routes and adds code routes without inline SQL', () => {
  const idx = read('worker/index.js');
  assert.match(idx, /from '\.\/familyInvite\.js'/);
  for (const r of ['/family/status', '/family/create', '/family/leave']) {
    assert.ok(idx.includes(`H['${r}']`), `existing route ${r} kept`);
  }
  for (const r of ['/family/invite', '/family/respond']) {
    assert.ok(!idx.includes(`H['${r}']`), `username invite route ${r} removed`);
  }
  assert.ok(!idx.includes('INSERT INTO family_invites'), 'no username invite can be created');
  for (const r of ['/family/code/create', '/family/code/list', '/family/code/revoke', '/family/code/join']) {
    assert.ok(idx.includes(`H['${r}']`), `new route ${r} present`);
  }
  assert.match(idx, /purgeFamilyCodes\(env,fid\)/);
  assert.match(idx, /purgeUserCodes\(env,u\.id\)/);
  const start = idx.indexOf("H['/family/code/create']");
  const end = idx.indexOf("H['/corrections/put']", start);
  assert.ok(start > 0 && end > start);
  const routes = idx.slice(start, end);
  assert.ok(!/\b(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/i.test(routes), 'family code routes contain no SQL text');
  assert.match(routes, /limit\(c,'write',u\.id\)/);
  const handoff = read('handoff/family-invite-codes.sql');
  assert.match(handoff, /CREATE TABLE IF NOT EXISTS family_join_codes/);
  for (const f of ['worker/familyInvite.js', 'worker/familyInviteCore.js']) {
    const src = read(f);
    assert.ok(!/CREATE TABLE/i.test(src), `${f} has no DDL`);
    assert.ok(!/\.prepare\(\s*['"`]\s*(SELECT|INSERT|UPDATE|DELETE)/i.test(src), `${f} has no inline SQL`);
  }
});

test('service worker cache version is bumped and caches the new modules', () => {
  const sw = read('sw.js');
  const m = sw.match(/const V='sk-v(\d+)'/);
  assert.ok(m && Number(m[1]) >= 72, 'cache version bumped');
  for (const f of ['dataPort.js', 'cookNow.js', 'grocerySections.js', 'costEstimate.js', 'turnstile-ui.js']) {
    assert.ok(sw.includes(`'${f}'`), `${f} cached`);
  }
});

test('six language catalogs include the new plain copy keys', () => {
  const dir = new URL('../lang/', import.meta.url);
  const files = readdirSync(dir).filter(f => f.endsWith('.json'));
  assert.equal(files.length, 6);
  const keys = [
    'Your data is yours.', 'Cook now', 'What can I cook now', 'Produce', 'Dairy', 'Meat', 'Dry goods', 'Frozen', 'Other',
    'This week: about {amount}', 'An estimate from your own numbers, not store prices.', 'Invite with a code',
    'Join with code', 'Share this code or link. It works once and expires in 24 hours.',
    'Only the family owner can create invite codes.'
  ];
  for (const f of files) {
    const ui = JSON.parse(readFileSync(new URL(f, dir), 'utf8')).ui;
    for (const k of keys) {
      assert.equal(typeof ui[k], 'string', `${f} missing ${k}`);
      assert.ok(ui[k].trim().length > 0, `${f} empty ${k}`);
    }
    assert.ok(!('Only the family owner can invite people.' in ui), `${f} keeps the old owner note`);
    for (const [k, v] of Object.entries(ui)) {
      assert.ok(!/username|invite someone|invited by/i.test(k + ' ' + v), `${f} has no username invite copy: ${k}`);
    }
  }
});

test('cloud family code helpers normalize codes, build links and call the new routes', async () => {
  const store = new Map();
  const hadLS = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const oldLS = globalThis.localStorage;
  const hadFetch = Object.prototype.hasOwnProperty.call(globalThis, 'fetch');
  const oldFetch = globalThis.fetch;
  globalThis.localStorage = {
    getItem: k => (store.has(String(k)) ? store.get(String(k)) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: k => { store.delete(String(k)); },
    key: i => [...store.keys()][i] ?? null,
    get length() { return store.size; }
  };
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
    const path = String(url).replace(/^\/cloud/, '');
    let out = { ok: 1 };
    if (path === '/family/code/list') out = { ok: 1, codes: [{ code: 'ABCD2345', created: 1, expires: 9 }, { code: 'bad' }] };
    else if (path === '/family/code/create') out = { ok: 1, code: 'wxyz 6789', expires: 123456789 };
    else if (path === '/family/code/revoke') out = { ok: 1 };
    else if (path === '/family/code/join') out = { ok: 1, accepted: true, familyId: 'f1' };
    return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    store.set('prepd_username', 'tester');
    store.set('prepd_owner', 'tester');
    const cloud = await import('../cloud.js?feature-wiring=1');
    assert.equal(cloud.inviteToFamily, undefined, 'username invite helper removed');
    assert.equal(cloud.respondFamilyInvite, undefined, 'legacy invite response helper removed');
    assert.equal(cloud.normalizeJoinCode(' abcd-2345 '), 'ABCD2345');
    assert.equal(cloud.normalizeJoinCode('short'), '');
    assert.equal(cloud.normalizeJoinCode('ABC0O1I2'), '', 'ambiguous characters rejected');
    assert.equal(cloud.familyJoinLink('abcd2345', 'https://go-prepd.vercel.app/'), 'https://go-prepd.vercel.app/?joincode=ABCD2345');
    assert.equal(cloud.familyJoinLink('abcd2345', 'https://go-prepd.vercel.app'), 'https://go-prepd.vercel.app/?joincode=ABCD2345');
    assert.equal(cloud.familyJoinLink('abcd2345', 'https://go-prepd.vercel.app/index.html'), 'https://go-prepd.vercel.app/index.html?joincode=ABCD2345');
    assert.equal(cloud.familyJoinLink('nope', 'https://go-prepd.vercel.app/'), '');
    assert.equal(await cloud.init(), true);
    const list = await cloud.familyCodes();
    assert.deepEqual(list, { codes: [{ code: 'ABCD2345', created: 1, expires: 9 }] });
    const made = await cloud.createFamilyCode();
    assert.deepEqual(made, { code: 'WXYZ6789', expires: 123456789 });
    assert.deepEqual(await cloud.revokeFamilyCode('abcd2345'), { ok: 1 });
    assert.deepEqual(await cloud.joinFamilyWithCode('abcd 2345'), { ok: 1, accepted: true, familyId: 'f1' });
    const last = calls[calls.length - 1];
    assert.equal(last.url, '/cloud/family/code/join');
    assert.deepEqual(last.body, { code: 'ABCD2345' });
    const rev = calls[calls.length - 2];
    assert.equal(rev.url, '/cloud/family/code/revoke');
    assert.deepEqual(rev.body, { code: 'ABCD2345' });
  } finally {
    if (hadLS) globalThis.localStorage = oldLS; else { try { delete globalThis.localStorage; } catch { globalThis.localStorage = undefined; } }
    if (hadFetch) globalThis.fetch = oldFetch; else { try { delete globalThis.fetch; } catch { globalThis.fetch = undefined; } }
  }
});
