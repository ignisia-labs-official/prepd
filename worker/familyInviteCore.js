// Core logic for Prepd Family join codes. No schema or query text in this file:
// every statement comes from the named @q blocks in the handoff schema file.
import { E } from './errors.js';

export const JOIN_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
export const JOIN_CODE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_ACTIVE_CODES = 20;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REQUIRED = [
  'member_by_user', 'owner_family', 'join_code_insert', 'join_codes_active',
  'join_codes_count_active', 'join_code_revoke', 'join_codes_purge_family',
  'join_code_lookup', 'join_code_consume', 'member_insert', 'family_by_id',
  'join_codes_delete_family', 'join_codes_delete_user'
];

export function parseQueries(sqlText) {
  const Q = {};
  for (const m of String(sqlText || '').matchAll(/\/\*\s*@q\s+([a-z0-9_]+)\s*\n([\s\S]*?)\*\//g)) {
    Q[m[1]] = m[2].trim();
  }
  for (const n of REQUIRED) {
    if (!Q[n]) throw new Error('Missing family invite query block: ' + n);
  }
  return Q;
}

export function normalizeJoinCode(v) {
  return String(v ?? '').trim().toUpperCase().replace(/[\s-]+/g, '');
}

const nowOf = opts => {
  const n = Number(opts?.now);
  return Number.isFinite(n) ? n : Date.now();
};
const changesOf = res => Number(res?.meta?.changes ?? res?.changes ?? 0);
const badCreate = () => new E('Could not create an invite code.', 500);
const badJoin = () => new E('That invite code is invalid or expired.', 404);

function sqlOf(Q, name) {
  const text = Q && Q[name];
  if (typeof text !== 'string' || !text) throw new Error('Missing family invite query block: ' + name);
  return text;
}
const stmt = (env, Q, name, ...p) => env.DB.prepare(sqlOf(Q, name)).bind(...p);
const first = (env, Q, name, ...p) => stmt(env, Q, name, ...p).first();
const run = (env, Q, name, ...p) => stmt(env, Q, name, ...p).run();
const all = async (env, Q, name, ...p) => (await stmt(env, Q, name, ...p).all()).results || [];

function userIdOf(user) {
  const id = String(user?.id || '').trim();
  if (!id) throw new E('Sign in first.', 401);
  return id;
}

function bytesOf(opts) {
  if (typeof opts?.random === 'function') {
    const v = opts.random(8);
    if (v && typeof v.length === 'number' && v.length >= 8) return v;
  }
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return b;
}

function newCode(opts) {
  for (let attempt = 0; attempt < 64; attempt++) {
    const b = bytesOf(opts);
    let s = '';
    for (let i = 0; i < 8; i++) s += ALPHABET[Number(b[i]) & 31];
    if (/[A-Z]/.test(s) && /[0-9]/.test(s)) return s;
  }
  throw badCreate();
}

async function ownerFamily(env, Q, user) {
  const uid = userIdOf(user);
  const fam = await first(env, Q, 'owner_family', uid);
  if (!fam || !fam.id) throw new E('Only the family owner can invite people.', 403);
  return fam;
}

async function purgeExpired(env, Q, familyId, now) {
  await run(env, Q, 'join_codes_purge_family', familyId, now);
}

export async function createJoinCode(env, Q, user, opts = {}) {
  const uid = userIdOf(user);
  const now = nowOf(opts);
  const fam = await ownerFamily(env, Q, user);
  await purgeExpired(env, Q, fam.id, now);
  const cnt = await first(env, Q, 'join_codes_count_active', fam.id, now);
  if ((Number(cnt?.n) || 0) >= MAX_ACTIVE_CODES) {
    throw new E('Too many active invite codes. Revoke one first.', 400);
  }
  const expires = now + JOIN_CODE_TTL_MS;
  for (let i = 0; i < 8; i++) {
    const code = newCode(opts);
    try {
      await run(env, Q, 'join_code_insert', code, fam.id, uid, now, expires);
      return { ok: 1, code, expires };
    } catch (e) {
      if (!/unique|constraint|primary key/i.test(String(e?.message || e))) throw badCreate();
    }
  }
  throw badCreate();
}

export async function listJoinCodes(env, Q, user, opts = {}) {
  const now = nowOf(opts);
  const fam = await ownerFamily(env, Q, user);
  await purgeExpired(env, Q, fam.id, now);
  const rows = await all(env, Q, 'join_codes_active', fam.id, now);
  const codes = rows.slice(0, MAX_ACTIVE_CODES).map(r => ({
    code: String(r?.code || ''),
    created: Number(r?.created) || 0,
    expires: Number(r?.expires) || 0
  })).filter(c => JOIN_CODE_RE.test(c.code));
  return { ok: 1, codes };
}

export async function revokeJoinCode(env, Q, user, rawCode) {
  const code = normalizeJoinCode(rawCode);
  if (!JOIN_CODE_RE.test(code)) throw new E('Enter a valid invite code.', 400);
  const fam = await ownerFamily(env, Q, user);
  const res = await run(env, Q, 'join_code_revoke', code, fam.id);
  if (changesOf(res) !== 1) throw new E('Code not found.', 404);
  return { ok: 1 };
}

export async function joinWithCode(env, Q, user, rawCode, opts = {}) {
  const uid = userIdOf(user);
  const code = normalizeJoinCode(rawCode);
  if (!JOIN_CODE_RE.test(code)) throw new E('Enter a valid invite code.', 400);
  const existing = await first(env, Q, 'member_by_user', uid);
  if (existing) throw new E('Leave your current family before joining another.', 400);
  const now = nowOf(opts);
  const row = await first(env, Q, 'join_code_lookup', code);
  if (!row || !row.family_id) throw badJoin();
  if (Number(row.used)) throw badJoin();
  if (!(Number(row.expires) > now)) throw badJoin();
  const fam = await first(env, Q, 'family_by_id', row.family_id);
  if (!fam || !fam.id) throw badJoin();
  // Consume the code and add the member in one batch. member_insert only fires when the
  // code was consumed by this user, and a unique conflict on user_id rolls the code back.
  let res;
  try {
    res = await env.DB.batch([
      stmt(env, Q, 'join_code_consume', uid, now, code, now),
      stmt(env, Q, 'member_insert', fam.id, uid, 'member', now, code)
    ]);
  } catch (e) {
    if (/unique|constraint|primary key/i.test(String(e?.message || e))) {
      const ex = await first(env, Q, 'member_by_user', uid);
      if (ex) throw new E('Leave your current family before joining another.', 400);
      throw badJoin();
    }
    throw e;
  }
  const consumed = changesOf(res && res[0]);
  const joined = changesOf(res && res[1]);
  if (consumed !== 1 || joined !== 1) throw badJoin();
  return { ok: 1, accepted: true, familyId: fam.id, familyName: fam.name };
}

export async function purgeFamilyCodes(env, Q, familyId) {
  const id = String(familyId || '').trim();
  if (!id) throw new E('Family not found.', 404);
  await run(env, Q, 'join_codes_delete_family', id);
  return { ok: 1 };
}

export async function purgeUserCodes(env, Q, userId) {
  const id = String(userId || '').trim();
  if (!id) throw new E('Sign in first.', 401);
  await run(env, Q, 'join_codes_delete_user', id, id);
  return { ok: 1 };
}
