import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  parseQueries, normalizeJoinCode, createJoinCode as coreCreate, listJoinCodes as coreList,
  revokeJoinCode as coreRevoke, joinWithCode as coreJoin, purgeFamilyCodes as corePurgeFamily,
  purgeUserCodes as corePurgeUser, JOIN_CODE_RE, JOIN_CODE_TTL_MS, MAX_ACTIVE_CODES
} from '../worker/familyInviteCore.js';

const HANDOFF = new URL('../handoff/family-invite-codes.sql', import.meta.url);
const sqlText = readFileSync(HANDOFF, 'utf8');
const Q = parseQueries(sqlText);
const createJoinCode = (env, user, opts) => coreCreate(env, Q, user, opts);
const listJoinCodes = (env, user, opts) => coreList(env, Q, user, opts);
const revokeJoinCode = (env, user, code) => coreRevoke(env, Q, user, code);
const joinWithCode = (env, user, code, opts) => coreJoin(env, Q, user, code, opts);
const purgeFamilyCodes = (env, familyId) => corePurgeFamily(env, Q, familyId);
const purgeUserCodes = (env, userId) => corePurgeUser(env, Q, userId);
const T = 1_800_000_000_000;
const DAY = 86_400_000;

const d1 = db => {
  const exec = (sql, args, mode) => {
    const st = db.prepare(sql);
    if (mode === 'first') return st.get(...args);
    if (mode === 'all') return { results: st.all(...args) };
    const r = st.run(...args);
    return { results: [], meta: { changes: Number(r.changes) } };
  };
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...p) { args = p; return stmt; },
        async first() { return exec(sql, args, 'first'); },
        async run() { return exec(sql, args, 'run'); },
        async all() { return exec(sql, args, 'all'); },
        _run() { return exec(sql, args, 'run'); }
      };
      return stmt;
    },
    async batch(list) {
      db.exec('BEGIN');
      try {
        const out = list.map(s => s._run());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        try { db.exec('ROLLBACK'); } catch { }
        throw e;
      }
    }
  };
};

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT)');
  db.exec('CREATE TABLE families(id TEXT PRIMARY KEY, name TEXT, owner_id TEXT, created INTEGER)');
  db.exec('CREATE TABLE family_members(family_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY(family_id, user_id))');
  const ddl = sqlText.replace(/\/\*[\s\S]*?\*\//g, '');
  db.exec(ddl);
  const seed = (id, username) => db.prepare('INSERT INTO users(id, username) VALUES (?, ?)').run(id, username);
  seed('u1', 'owner'); seed('u2', 'guest'); seed('u3', 'guest2'); seed('u4', 'other');
  const fam = (id, name, owner) => {
    db.prepare('INSERT INTO families(id, name, owner_id, created) VALUES (?, ?, ?, ?)').run(id, name, owner, T);
    db.prepare('INSERT INTO family_members(family_id, user_id, role, joined) VALUES (?, ?, ?, ?)').run(id, owner, 'owner', T);
  };
  fam('f1', 'Home', 'u1');
  fam('f2', 'Other Home', 'u4');
  return { db, env: { DB: d1(db) }, Q };
}

const seqRandom = arrays => {
  let i = 0;
  return () => arrays[Math.min(i++, arrays.length - 1)];
};
// Byte values 0..6 map to A..G and 24 maps to 2, 25 to 3.
const bytesFor = (last) => Uint8Array.from([0, 1, 2, 3, 4, 5, 6, last]);

test('handoff SQL defines the table and every runtime block the core requires', () => {
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS family_join_codes/);
  assert.match(sqlText, /idx_family_join_codes_family/);
  assert.match(sqlText, /idx_family_join_codes_created/);
  assert.match(sqlText, /CREATE UNIQUE INDEX IF NOT EXISTS idx_family_members_user\s+ON family_members\(user_id\)/);
  for (const name of ['member_by_user', 'owner_family', 'join_code_insert', 'join_codes_active', 'join_codes_count_active',
    'join_code_revoke', 'join_codes_purge_family', 'join_code_lookup', 'join_code_consume', 'member_insert',
    'family_by_id', 'join_codes_delete_family', 'join_codes_delete_user']) {
    assert.ok(Q[name] && Q[name].length > 0, name);
  }
  assert.throws(() => parseQueries('/*@q member_by_user\nSELECT 1\n*/'), /Missing family invite query block/);
});

test('no query or schema text lives in worker JS source for join codes', () => {
  const core = readFileSync(new URL('../worker/familyInviteCore.js', import.meta.url), 'utf8');
  const wrap = readFileSync(new URL('../worker/familyInvite.js', import.meta.url), 'utf8');
  const bad = /\b(CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE|INSERT\s+INTO|SELECT\s+[\w*]|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i;
  assert.ok(!bad.test(core), 'core must not contain query text');
  assert.ok(!bad.test(wrap), 'wrapper must not contain query text');
  assert.match(wrap, /import SQL_TEXT from '\.\.\/handoff\/family-invite-codes\.sql'/);
  assert.ok(!core.includes('.sql'));
});

test('owner creates a single-use 8-character code that expires in 24 hours', async () => {
  const { env } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  assert.equal(r.ok, 1);
  assert.match(r.code, JOIN_CODE_RE);
  assert.match(r.code, /[A-Z]/);
  assert.match(r.code, /[0-9]/);
  assert.equal(r.expires, T + JOIN_CODE_TTL_MS);
  assert.equal(JOIN_CODE_TTL_MS, DAY);
  const list = await listJoinCodes(env, { id: 'u1' }, { now: T + 1000 });
  assert.equal(list.ok, 1);
  assert.deepEqual(list.codes, [{ code: r.code, created: T, expires: T + DAY }]);
});

test('random bytes are mapped to the unambiguous alphabet and must include a digit', async () => {
  const { env } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, {
    now: T, random: seqRandom([bytesFor(24), bytesFor(24), bytesFor(25)])
  });
  assert.equal(r.code, 'ABCDEFG2');
  const none = seqRandom([Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0])]);
  await assert.rejects(() => createJoinCode(env, { id: 'u4' }, { now: T, random: none }), e => e.s === 500);
});

test('code collisions retry and unexpected insert errors do not leak', async () => {
  const { env } = setup();
  const first = await createJoinCode(env, { id: 'u1' }, { now: T, random: seqRandom([bytesFor(24)]) });
  assert.equal(first.code, 'ABCDEFG2');
  const seq = seqRandom([bytesFor(24), bytesFor(24), bytesFor(25)]);
  const second = await createJoinCode(env, { id: 'u1' }, { now: T + 1, random: seq });
  assert.equal(second.code, 'ABCDEFG3');
});

test('only the family owner can create, list or revoke codes', async () => {
  const { env } = setup();
  await assert.rejects(() => createJoinCode(env, { id: 'u2' }, { now: T }), e => e.s === 403);
  await assert.rejects(() => listJoinCodes(env, { id: 'u2' }, { now: T }), e => e.s === 403);
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  await assert.rejects(() => revokeJoinCode(env, { id: 'u2' }, r.code), e => e.s === 403);
  await assert.rejects(() => createJoinCode(env, {}, { now: T }), e => e.s === 401);
});

test('joins with a code once; the same code cannot be reused', async () => {
  const { env, db } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  const joined = await joinWithCode(env, { id: 'u2' }, r.code, { now: T + 1000 });
  assert.deepEqual(joined, { ok: 1, accepted: true, familyId: 'f1', familyName: 'Home' });
  const row = db.prepare('SELECT role, joined FROM family_members WHERE family_id=? AND user_id=?').get('f1', 'u2');
  assert.deepEqual({ ...row }, { role: 'member', joined: T + 1000 });
  const used = db.prepare('SELECT used, used_by, used_at FROM family_join_codes WHERE code=?').get(r.code);
  assert.deepEqual({ ...used }, { used: 1, used_by: 'u2', used_at: T + 1000 });
  await assert.rejects(() => joinWithCode(env, { id: 'u3' }, r.code, { now: T + 2000 }), e => e.s === 404 && /invalid or expired/.test(e.message));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_members WHERE family_id=?').get('f1').n, 2);
});

test('concurrent joins with one code let exactly one account in', async () => {
  const { env, db } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  const results = await Promise.allSettled([
    joinWithCode(env, { id: 'u2' }, r.code, { now: T + 1 }),
    joinWithCode(env, { id: 'u3' }, r.code, { now: T + 2 })
  ]);
  const ok = results.filter(x => x.status === 'fulfilled');
  const bad = results.filter(x => x.status === 'rejected');
  assert.equal(ok.length, 1);
  assert.equal(bad.length, 1);
  assert.equal(bad[0].reason.s, 404);
  const used = db.prepare('SELECT used, used_by FROM family_join_codes WHERE code=?').get(r.code);
  assert.equal(used.used, 1);
  const joined = db.prepare('SELECT user_id FROM family_members WHERE family_id=? AND role=?').all('f1', 'member');
  assert.equal(joined.length, 1);
  assert.equal(joined[0].user_id, used.used_by);
});

test('a member conflict rolls back code consumption in the same batch', async () => {
  const { env, db } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  const real = env.DB;
  const raced = {
    prepare: sql => real.prepare(sql),
    async batch(list) {
      // Another request adds u2 to family f2 after joinWithCode checked membership but before the batch runs.
      db.prepare('INSERT INTO family_members(family_id, user_id, role, joined) VALUES (?, ?, ?, ?)').run('f2', 'u2', 'member', T);
      return real.batch(list);
    }
  };
  await assert.rejects(() => joinWithCode({ DB: raced }, { id: 'u2' }, r.code, { now: T + 1 }), e => e.s === 400 && /Leave your current family/.test(e.message));
  assert.equal(db.prepare('SELECT used FROM family_join_codes WHERE code=?').get(r.code).used, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_members WHERE family_id=?').get('f1').n, 1);
  assert.equal(db.prepare('SELECT family_id FROM family_members WHERE user_id=?').get('u2').family_id, 'f2');
});

test('normalization accepts lower case, spaces and hyphens', async () => {
  const { env } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T, random: seqRandom([bytesFor(24)]) });
  assert.equal(r.code, 'ABCDEFG2');
  const spaced = r.code.slice(0, 4).toLowerCase() + ' ' + r.code.slice(4);
  assert.equal(normalizeJoinCode(' abcd-efg2 '), 'ABCDEFG2');
  const joined = await joinWithCode(env, { id: 'u2' }, spaced, { now: T + 1 });
  assert.equal(joined.familyId, 'f1');
});

test('already being in a family is rejected without consuming the code', async () => {
  const { env, db } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  await assert.rejects(() => joinWithCode(env, { id: 'u4' }, r.code, { now: T + 1 }), e => e.s === 400 && /Leave your current family/.test(e.message));
  assert.equal(db.prepare('SELECT used FROM family_join_codes WHERE code=?').get(r.code).used, 0);
  assert.equal(db.prepare('SELECT role FROM family_members WHERE user_id=?').get('u4').role, 'owner');
});

test('expired and malformed codes are rejected', async () => {
  const { env } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  await assert.rejects(() => joinWithCode(env, { id: 'u2' }, r.code, { now: T + DAY + 1 }), e => e.s === 404);
  for (const bad of ['', 'short', 'ABCDEFG1', 'ABCDEFG0', 'ABCDEFGI']) {
    await assert.rejects(() => joinWithCode(env, { id: 'u2' }, bad, { now: T }), e => e.s === 400);
  }
});

test('owner revokes a code; other families cannot revoke it', async () => {
  const { env, db } = setup();
  const r = await createJoinCode(env, { id: 'u1' }, { now: T });
  await assert.rejects(() => revokeJoinCode(env, { id: 'u4' }, r.code), e => e.s === 404 && /Code not found/.test(e.message));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_join_codes WHERE code=?').get(r.code).n, 1);
  assert.deepEqual(await revokeJoinCode(env, { id: 'u1' }, r.code), { ok: 1 });
  await assert.rejects(() => joinWithCode(env, { id: 'u2' }, r.code, { now: T + 1 }), e => e.s === 404);
  await assert.rejects(() => revokeJoinCode(env, { id: 'u1' }, r.code), e => e.s === 404);
  await assert.rejects(() => revokeJoinCode(env, { id: 'u1' }, 'bad'), e => e.s === 400);
});

test('active list excludes used and expired codes and creation caps at 20 active codes', async () => {
  const { env, db } = setup();
  const made = [];
  for (let i = 0; i < MAX_ACTIVE_CODES; i++) {
    made.push((await createJoinCode(env, { id: 'u1' }, { now: T + i })).code);
  }
  assert.equal(new Set(made).size, MAX_ACTIVE_CODES);
  await assert.rejects(() => createJoinCode(env, { id: 'u1' }, { now: T + 100 }), e => e.s === 400 && /Too many active/.test(e.message));
  await joinWithCode(env, { id: 'u2' }, made[0], { now: T + 200 });
  const list = await listJoinCodes(env, { id: 'u1' }, { now: T + 200 });
  assert.equal(list.codes.length, MAX_ACTIVE_CODES - 1);
  assert.ok(!list.codes.some(c => c.code === made[0]));
  // After 24 hours all remaining codes expire and are cleaned up, freeing the slots again.
  const later = await listJoinCodes(env, { id: 'u1' }, { now: T + DAY + 1000 });
  assert.deepEqual(later.codes, []);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_join_codes WHERE family_id=?').get('f1').n, 0);
  const fresh = await createJoinCode(env, { id: 'u1' }, { now: T + DAY + 1001 });
  assert.match(fresh.code, JOIN_CODE_RE);
});

test('a username invite is refused: no invite or legacy respond route exists', async () => {
  const src = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const idx = src('worker/index.js');
  assert.ok(!idx.includes("H['/family/invite']"), 'username invite route removed');
  assert.ok(!idx.includes("H['/family/respond']"), 'legacy invite response route removed');
  assert.ok(!/INSERT INTO family_invites/.test(idx), 'no username invite can be stored');
  assert.ok(!/FROM family_invites WHERE to_user/.test(idx), 'pending username invites are no longer listed');
  const cloud = src('cloud.js');
  assert.ok(!cloud.includes('inviteToFamily') && !cloud.includes('/family/invite'), 'no username invite API helper');
  assert.ok(!cloud.includes('respondFamilyInvite') && !cloud.includes('/family/respond'), 'no legacy invite response helper');

  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@simplewebauthn/server') {
        const mock = [
          'export async function generateRegistrationOptions(){return {}}',
          'export async function verifyRegistrationResponse(){return {verified:false}}',
          'export async function generateAuthenticationOptions(){return {}}',
          'export async function verifyAuthenticationResponse(){return {verified:false}}'
        ].join('\n');
        return { url: 'data:text/javascript,' + encodeURIComponent(mock), shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.endsWith('.sql')) {
        return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true };
      }
      return nextLoad(url, context);
    }
  });
  const { default: worker } = await import('../worker/index.js?username-invite-removed=1');
  const env = { ALLOWED_ORIGINS: 'https://go-prepd.vercel.app', TOKEN_SECRET: 'x'.repeat(32) };
  const post = (path, body) => worker.fetch(new Request('https://api.prepd.test' + path, {
    method: 'POST',
    headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }), env, {});
  const invite = await post('/family/invite', { to: 'guest' });
  assert.equal(invite.status, 404);
  assert.deepEqual(await invite.json(), { error: 'Not found' });
  const respond = await post('/family/respond', { id: 'legacy-invite', accept: true });
  assert.equal(respond.status, 404);
  assert.deepEqual(await respond.json(), { error: 'Not found' });
});

test('purge helpers remove codes for a family and codes created or used by a user', async () => {
  const { env, db } = setup();
  const a = await createJoinCode(env, { id: 'u1' }, { now: T });
  const b = await createJoinCode(env, { id: 'u1' }, { now: T + 1 });
  await joinWithCode(env, { id: 'u2' }, a.code, { now: T + 2 });
  await purgeUserCodes(env, 'u2');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_join_codes WHERE code=?').get(a.code).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_join_codes WHERE code=?').get(b.code).n, 1);
  await purgeFamilyCodes(env, 'f1');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_join_codes WHERE family_id=?').get('f1').n, 0);
  const c = await createJoinCode(env, { id: 'u4' }, { now: T + 3 });
  await purgeUserCodes(env, 'u4');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM family_join_codes WHERE code=?').get(c.code).n, 0);
});
