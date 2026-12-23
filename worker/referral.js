// Referral feature (v3). All referral SQL lives in ../handoff/referral-schema.sql:
// plain DDL at the top, runtime statements in /*@q name ... */ blocks.
import SQL_TEXT from '../handoff/referral-schema.sql';
import { E } from './errors.js';

const Q = {};
for (const m of SQL_TEXT.matchAll(/\/\*\s*@q\s+([a-z0-9_]+)\s*\n([\s\S]*?)\*\//g)) Q[m[1]] = m[2].trim();
const REQUIRED = [
  'code_by_user', 'code_insert', 'code_update', 'sender_by_code', 'sender_by_share', 'user_by_id', 'user_family',
  'attachment_get', 'attachment_insert', 'attachment_mark_rewarded', 'attachment_sender_day', 'attachment_sender_week', 'attachment_24h',
  'events_for_attachments_24h', 'event_exists', 'event_insert', 'event_confirm_due', 'hold_release', 'event_counts',
  'plans_by_user', 'recipes_by_user', 'delete_events', 'event_revoke', 'delete_attachments', 'delete_codes',
  'limit_get', 'limit_upsert', 'limit_prune', 'user_joined', 'attachment_last_sender'
];
for (const n of REQUIRED) {
  if (!Q[n]) throw new Error('Missing referral SQL block: ' + n);
}

const HOUR = 3600000, DAY = 86400000, WEEK = 7 * DAY, PENDING_MS = 48 * HOUR;
const HOLD_RELEASE_MS = WEEK;
// Device buckets are per-browser; IP buckets aggregate every device behind one address and are
// enforced independently, so a fresh device id can never raise or reset the IP allowance.
const LOOKUP_DEVICE_MAX = 30, LOOKUP_IP_MAX = 60, SIGNUP_DEVICE_MAX = 10, SIGNUP_IP_MAX = 30, SHARE_IP_MAX = 120;
const DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/, CODE_RE = /^[A-Z0-9]{8}$/, SHARE_RE = /^[A-Za-z0-9_-]{20,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, SLOTS = ['breakfast', 'lunch', 'dinner'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const enc = new TextEncoder();

export const referralOn = env => String(env.REFERRAL_ON || '0') === '1';
const sql = (env, name, ...p) => env.DB.prepare(Q[name]).bind(...p);
const first = (env, name, ...p) => sql(env, name, ...p).first();
const run = (env, name, ...p) => sql(env, name, ...p).run();
const all = async (env, name, ...p) => (await sql(env, name, ...p).all()).results || [];

function b64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function shaHex(text) {
  return b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)))).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
}
function newCode() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += ALPHABET[x & 31];
  if (!/[A-Z]/.test(s) || !/[0-9]/.test(s)) return newCode();
  return s;
}
const newShareId = () => b64u(crypto.getRandomValues(new Uint8Array(18)));
const notFound = () => new E('Not found', 404);
const normCode = v => String(v || '').trim().toUpperCase();
const codesOf = raw => (Array.isArray(raw) ? raw : [raw]).map(normCode).filter(c => CODE_RE.test(c)).slice(0, 4);
const parseData = raw => {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  try { const v = JSON.parse(raw); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
};
const validDate = s => { if (typeof s !== 'string' || !DATE_RE.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; };
const validPlan = p => p && validDate(p.date) && ((typeof p.recipeId === 'number' && Number.isFinite(p.recipeId)) || (typeof p.recipeId === 'string' && p.recipeId.trim().length > 0));
const slotOf = s => SLOTS.includes(s) ? s : 'dinner';

function mondayOf(date) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const addDays = (date, n) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const parsedRows = list => list.map(raw => parseData(raw?.data)).filter(Boolean);
function mergeRows(...groups) {
  const byId = new Map();
  let anon = 0;
  for (const row of groups.flat()) {
    const key = row.id != null ? 'id:' + String(row.id) : 'row:' + (anon++);
    if (!byId.has(key)) byId.set(key, row);
  }
  return [...byId.values()];
}
// Rows stored under one id only (the user's own rows).
async function ownRows(env, userId, name) {
  return mergeRows(parsedRows(await all(env, name, userId)));
}
// Saved plans and recipes live under the user id, and under the family id when the user belongs to a family.
async function readRows(env, userId, name) {
  const groups = [parsedRows(await all(env, name, userId))];
  const fam = await first(env, 'user_family', userId);
  if (fam && fam.family_id) groups.push(parsedRows(await all(env, name, fam.family_id)));
  return mergeRows(...groups);
}

async function ensureCode(env, userId) {
  let r = await first(env, 'code_by_user', userId);
  if (r && r.code && r.share_id) return r;
  for (let i = 0; i < 8; i++) {
    try {
      await run(env, 'code_insert', userId, newCode(), newShareId(), Date.now());
    } catch { }
    r = await first(env, 'code_by_user', userId);
    if (r && r.code && r.share_id) return r;
  }
  throw new Error('Could not create an invite code.');
}

async function confirmDue(env, senderId, t = Date.now()) {
  // Held events are released after a week so they never stay pending forever.
  await run(env, 'hold_release', senderId, t - HOLD_RELEASE_MS);
  await run(env, 'event_confirm_due', t, senderId, t);
}

async function statusOf(env, userId) {
  const t = Date.now();
  await confirmDue(env, userId, t);
  const r = await ensureCode(env, userId);
  const [c, u, a] = await Promise.all([
    first(env, 'event_counts', userId),
    first(env, 'user_joined', userId),
    first(env, 'attachment_last_sender', userId)
  ]);
  return {
    code: r.code,
    shareId: r.share_id,
    pending: Number(c?.pending) || 0,
    confirmed: Number(c?.confirmed) || 0,
    joinedAt: Number(u?.created) || 0,
    lastInviteAt: Number(a?.last_at) || 0
  };
}

async function hitLimit(env, subject, action, t, win, max) {
  const ws = Math.floor(t / win) * win;
  const r = await first(env, 'limit_upsert', subject, action, ws);
  const n = Number(r?.n) || 0;
  if (Math.random() < 0.02) {
    try { await run(env, 'limit_prune', t - 8 * DAY); } catch { }
  }
  if (n > max) throw new E('Too many requests. Wait a while and try again.', 429);
}
async function ipKey(ip) {
  return 'ip:' + await shaHex(String(ip || 'x'));
}
async function deviceKey(device, ip) {
  const dev = String(device || '');
  return DEVICE_RE.test(dev) ? 'dev:' + dev : 'dev:none:' + await ipKey(ip);
}
// Charge the IP bucket first and always, then the device bucket. Refused device attempts still
// count against the IP allowance, and rotating the device id cannot bypass the IP cap.
async function hitDeviceAndIp(env, device, ip, action, t, win, deviceMax, ipMax) {
  await hitLimit(env, await ipKey(ip), action, t, win, ipMax);
  await hitLimit(env, await deviceKey(device, ip), action, t, win, deviceMax);
}

export async function referralStatus(env, userId) {
  if (!referralOn(env)) throw notFound();
  return statusOf(env, userId);
}

export async function referralRotate(env, userId) {
  if (!referralOn(env)) throw notFound();
  await ensureCode(env, userId);
  const t = Date.now();
  let done = false;
  for (let i = 0; i < 8 && !done; i++) {
    try {
      await run(env, 'code_update', newCode(), newShareId(), t, userId);
      done = true;
    } catch { }
  }
  if (!done) throw new Error('Could not rotate the invite code.');
  return statusOf(env, userId);
}

export async function referralLookup(env, rawCode, device, ip) {
  if (!referralOn(env)) throw notFound();
  const t = Date.now();
  await hitDeviceAndIp(env, device, ip, 'code_lookup', t, HOUR, LOOKUP_DEVICE_MAX, LOOKUP_IP_MAX);
  const code = normCode(rawCode);
  if (!CODE_RE.test(code)) throw new E('This invite link is not valid.', 404);
  const r = await first(env, 'sender_by_code', code);
  if (!r) throw new E('This invite link is not valid.', 404);
  return { ok: 1, shareId: r.share_id };
}

export async function referralShare(env, rawId, ip = 'x') {
  if (!referralOn(env)) throw notFound();
  const t = Date.now();
  await hitLimit(env, await ipKey(ip), 'share_view', t, HOUR, SHARE_IP_MAX);
  const id = String(rawId || '');
  if (!SHARE_RE.test(id)) throw new E('This shared plan is not available.', 404);
  const row = await first(env, 'sender_by_share', id);
  if (!row) throw new E('This shared plan is not available.', 404);
  const senderId = row.user_id, day = new Date(t).toISOString().slice(0, 10);
  await confirmDue(env, senderId, t);
  const counts = await first(env, 'event_counts', senderId);

  const names = new Map();
  for (const r of await readRows(env, senderId, 'recipes_by_user')) {
    if (r.id == null) continue;
    const name = typeof r.name === 'string' ? r.name.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    if (name) names.set(String(r.id), name);
  }

  const groups = new Map();
  for (const p of await readRows(env, senderId, 'plans_by_user')) {
    if (!validPlan(p)) continue;
    const wk = mondayOf(p.date), name = names.get(String(p.recipeId));
    if (!name) continue;
    if (!groups.has(wk)) groups.set(wk, []);
    groups.get(wk).push({ date: p.date, slot: slotOf(p.slot), name });
  }

  const curWk = mondayOf(day);
  let week = curWk;
  if (!groups.has(curWk)) {
    const curMs = Date.parse(curWk + 'T00:00:00Z');
    const best = [...groups.keys()].map(w => ({ w, d: Math.round((Date.parse(w + 'T00:00:00Z') - curMs) / DAY) }))
      .sort((a, b) => Math.abs(a.d) - Math.abs(b.d) || b.d - a.d)[0];
    if (best) week = best.w;
  }
  const plans = groups.get(week) || [];
  const order = { breakfast: 0, lunch: 1, dinner: 2 };
  const days = [...Array(7)].map((_, i) => {
    const date = addDays(week, i);
    return {
      date,
      meals: plans.filter(p => p.date === date).sort((a, b) => (order[a.slot] - order[b.slot]) || a.name.localeCompare(b.name)).slice(0, 12)
    };
  });
  return {
    ok: 1,
    weekStart: week,
    days,
    style: (Number(counts?.confirmed) || 0) >= 3 ? 'menu' : 'classic'
  };
}

export async function referralSignupGate(env, rawCode, device, ip) {
  if (!referralOn(env)) return;
  // Only well-formed invite codes use the quota, so typos and junk cannot burn signup attempts.
  if (!codesOf(rawCode).length) return;
  const t = Date.now();
  await hitDeviceAndIp(env, device, ip, 'signup_code', t, DAY, SIGNUP_DEVICE_MAX, SIGNUP_IP_MAX);
}

// Resolves the first valid, non-self invite code and records the attachment. The day/week caps
// are enforced inside attachment_insert so concurrent signups cannot exceed them.
export async function referralAfterSignupCode(env, user, rawCode) {
  if (!referralOn(env)) return '';
  try { await ensureCode(env, user.id); } catch (e) { console.error('referral code', e); }
  const codes = codesOf(rawCode);
  if (!codes.length) return '';
  const t = Date.now(), uk = String(user.uk || user.username || '').toLowerCase();
  for (const code of codes) {
    const sender = await first(env, 'sender_by_code', code);
    if (!sender) continue;
    const owner = await first(env, 'user_by_id', sender.user_id);
    if (!owner) continue;
    if (owner.id === user.id || String(owner.uk || '').toLowerCase() === uk) continue;
    const res = await run(env, 'attachment_insert', user.id, owner.id, code, t, owner.id, t - DAY, owner.id, t - WEEK);
    if ((res?.meta?.changes || 0) > 0) return code;
  }
  return '';
}

export async function referralAfterSignup(env, user, rawCode) {
  return !!(await referralAfterSignupCode(env, user, rawCode));
}

export async function referralAfterSync(env, userId) {
  if (!referralOn(env)) return;
  const att = await first(env, 'attachment_get', userId);
  if (!att || att.rewarded_at != null) return;
  if (await first(env, 'event_exists', userId)) {
    await run(env, 'attachment_mark_rewarded', Date.now(), userId);
    return;
  }
  // Count only plans stored under the invitee's own user id. Family-shared rows are skipped:
  // otherwise an invitee who joins the sender's family would inherit the sender's meal plans.
  const dates = new Set();
  let meals = 0;
  for (const p of await ownRows(env, userId, 'plans_by_user')) {
    if (!validPlan(p)) continue;
    meals++;
    dates.add(p.date);
  }
  if (meals < 3 || dates.size < 2) return;
  const t = Date.now(), senderId = att.sender_id;
  const n24 = Number((await first(env, 'attachment_24h', senderId, t - DAY))?.n) || 0;
  const qualifiedBefore = Number((await first(env, 'events_for_attachments_24h', senderId, t - DAY))?.n) || 0;
  const hold = n24 >= 5 && (qualifiedBefore + 1) * 2 < n24 ? 1 : 0;
  await run(env, 'event_insert', userId, senderId, hold, meals, dates.size, t, t + PENDING_MS);
  await run(env, 'attachment_mark_rewarded', t, userId);
}

export async function referralAfterTouch(env, userId) {
  if (!referralOn(env)) return;
  await confirmDue(env, userId, Date.now());
}

export function referralDeleteStatements(env, userId) {
  return [
    sql(env, 'delete_events', userId, userId),
    sql(env, 'delete_attachments', userId, userId),
    sql(env, 'delete_codes', userId)
  ];
}

export async function referralDeleteUser(env, userId) {
  await env.DB.batch(referralDeleteStatements(env, userId));
}
