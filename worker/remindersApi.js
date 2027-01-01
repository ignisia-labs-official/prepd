import { usualDays, nextReminderAt, pushSlotMinute, PUSH_DEFAULT_MINUTE, PUSH_MAX_WEEK } from '../reminders.mjs';
import { normalizeSub, pushConfigured, sendPush } from './pushSend.js';
import { buildTestReminder } from './pushTemplates.mjs';
import { readLimitedText, clientIp } from './net.js';

export const PUSH_PATHS = new Set([
  '/push/save', '/push/delete', '/push/claim', '/push/test',
  '/push/guest/register', '/push/guest/update', '/push/guest/delete'
]);

const ENCODING = new TextEncoder();
const LANGS = new Set(['en', 'zh', 'hi', 'es', 'ar', 'fr']);
const MAX_BODY = 65536;
const MAX_DEVICES = 5;
const MEM = new Map();

const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra
  }
});
const first = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).first();
const all = async (env, sql, ...p) => (await env.DB.prepare(sql).bind(...p).all()).results || [];
const run = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).run();
const clampInt = (v, lo, hi, def) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.trunc(n))) : def;
};

const b64u = bytes => {
  let s = '';
  for (const c of bytes) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const rnd = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', ENCODING.encode(String(s)))));

function originOf(req) {
  const o = req.headers.get('Origin');
  if (o) return o;
  const h = (req.headers.get('X-Forwarded-Host') || '').split(',')[0].trim();
  const p = (req.headers.get('X-Forwarded-Proto') || 'https').toLowerCase();
  return h && p === 'https' ? 'https://' + h : '';
}
const originAllowed = (env, origin) => String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).includes(origin);

async function allow(env, binding, key, limit, periodMs = 60000) {
  if (binding && env[binding] && typeof env[binding].limit === 'function') {
    try { return !!(await env[binding].limit({ key })).success } catch { }
  }
  const now = Date.now();
  let b = MEM.get(key);
  if (!b || now - b.at >= periodMs) { b = { n: 0, at: now }; MEM.set(key, b) }
  b.n++;
  if (MEM.size > 2000) { for (const [k, v] of MEM) if (now - v.at >= periodMs) MEM.delete(k); while (MEM.size > 2000) MEM.delete(MEM.keys().next().value) }
  return b.n <= limit;
}
function bearer(req, b) {
  const h = String(req.headers.get('Authorization') || '');
  const x = /^Bearer\s+(.+)$/i.exec(h);
  const t = x ? x[1].trim() : (typeof b?.token === 'string' ? b.token : '');
  return /^[A-Za-z0-9_-]{20,200}$/.test(t) ? t : '';
}
async function readJson(req, res) {
  if (!/^application\/json/i.test(req.headers.get('Content-Type') || '')) { res.status = 415; return null }
  try {
    const txt = await readLimitedText(req, MAX_BODY);
    const b = JSON.parse(txt || '{}');
    if (!b || typeof b !== 'object' || Array.isArray(b)) { res.status = 400; return null }
    return b;
  } catch (e) {
    res.status = e && e.s === 413 ? 413 : 400;
    return null;
  }
}

const cleanTz = v => {
  const s = String(v ?? '').trim().slice(0, 60);
  if (!s) return 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: s }); return s } catch { return 'UTC' }
};
const cleanLang = v => LANGS.has(String(v || '').toLowerCase()) ? String(v).toLowerCase() : 'en';
const cleanMinute = v => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1439) return null;
  return (Math.round(n / 5) * 5) % 1440;
};
const cleanCap = v => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 7 ? n : null;
};
const cleanDays = v => {
  let a = v;
  if (typeof a === 'string') { try { a = JSON.parse(a) } catch { return null } }
  if (!Array.isArray(a)) return null;
  const out = [...new Set(a.map(Number).filter(x => Number.isInteger(x) && x >= 0 && x <= 6))].sort((x, y) => x - y);
  return out.length ? out : null;
};
const cleanSummary = v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return {
    useFirst: clampInt(v.useFirst, 0, 100000, 0),
    upcoming3: clampInt(v.upcoming3, 0, 100000, 0),
    hasData: !!v.hasData,
    recipes: !!v.recipes,
    lastPlanAt: Number.isFinite(+v.lastPlanAt) && +v.lastPlanAt > 0 ? Math.trunc(+v.lastPlanAt) : 0
  };
};
const parseSummary = s => { try { return cleanSummary(JSON.parse(s)) } catch { return null } };

function tokenFromCookie(req) {
  const m = /(?:^|;\s*)prepd_sess=([^;]+)/.exec(req.headers.get('Cookie') || '');
  return m && /^[A-Za-z0-9_-]{20,128}$/.test(m[1]) ? m[1] : '';
}
async function accountUser(req, env) {
  const token = tokenFromCookie(req) || bearer(req, null);
  if (!token) return null;
  const h = await sha(token);
  const row = await first(env,
    'SELECT s.user_id AS id, s.exp FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.h = ?', h);
  return row && row.exp > Date.now() ? { id: row.id } : null;
}

async function accountDays(env, userId, now, tz) {
  try {
    const r = await first(env, "SELECT data FROM sync_rows WHERE user_id = ? AND t = 'settings' AND id = 'habits' AND del = 0", userId);
    const habits = r ? (JSON.parse(r.data).value || {}) : {};
    return usualDays(habits, now, tz);
  } catch { return [0, 6] }
}

async function saveAccountState(env, ownerKey, userId, b, now) {
  const st = await first(env, 'SELECT * FROM reminder_state WHERE owner_key = ?', ownerKey);
  const tz = cleanTz(b.tz !== undefined ? b.tz : st?.tz);
  const lang = cleanLang(b.lang !== undefined ? b.lang : st?.lang);
  const requestedMinute = cleanMinute(b.localMinute);
  const minute = requestedMinute === null ? (st ? st.local_minute : pushSlotMinute(ownerKey)) : requestedMinute;
  const days = cleanDays(b.days) || cleanDays(st?.days) || await accountDays(env, userId, now, tz);
  const cap = cleanCap(b.maxPerWeek) ?? (st ? st.max_per_week : PUSH_MAX_WEEK);
  const daysText = JSON.stringify(days);
  const changed = !st || !st.next_due_at || st.tz !== tz || st.lang !== lang || st.local_minute !== minute || st.days !== daysText || st.max_per_week !== cap;
  const next = changed ? nextReminderAt({ now, tz, days, localMinute: minute }) : st.next_due_at;
  await run(env,
    `INSERT INTO reminder_state(owner_key,next_due_at,tz,lang,local_minute,days,max_per_week,sent,ignored,counted,created,updated,last_open_at)
     VALUES(?,?,?,?,?,?,?,'[]',0,0,?,?,?)
     ON CONFLICT(owner_key) DO UPDATE SET
       next_due_at=excluded.next_due_at,tz=excluded.tz,lang=excluded.lang,local_minute=excluded.local_minute,
       days=excluded.days,max_per_week=excluded.max_per_week,last_open_at=excluded.last_open_at,updated=excluded.updated`,
    ownerKey, next, tz, lang, minute, daysText, cap, now, now, now);
}

async function saveSubscription(env, ownerKey, userId, guestHash, sub, now) {
  await run(env,
    `INSERT INTO reminder_subs(id,owner_key,user_id,guest_hash,endpoint,sub,active,created,updated)
     VALUES(?,?,?,?,?,?,1,?,?)
     ON CONFLICT(endpoint) DO UPDATE SET owner_key=excluded.owner_key,user_id=excluded.user_id,guest_hash=excluded.guest_hash,sub=excluded.sub,active=1,updated=excluded.updated`,
    rnd(16), ownerKey, userId, guestHash, sub.endpoint, JSON.stringify(sub), now, now);
}

async function accountSave(req, env, b, res) {
  const u = await accountUser(req, env);
  if (!u) { res.status = 401; return { error: 'Sign in first.' } }
  if (!(await allow(env, 'RL_WRITE', 'push:' + u.id, 30))) { res.status = 429; return { error: 'Too many requests. Wait a minute and try again.' } }
  const sub = normalizeSub(b.sub);
  if (!sub) { res.status = 400; return { error: 'Bad request' } }
  const ownerKey = 'u:' + u.id, now = Date.now();
  const ex = await first(env, 'SELECT owner_key,user_id FROM reminder_subs WHERE endpoint = ?', sub.endpoint);
  if (ex && ex.user_id && ex.owner_key !== ownerKey) { res.status = 400; return { error: 'Bad request' } }
  // A guest subscription can only move to an account through /push/claim with the guest token.
  if (ex && !ex.user_id) { res.status = 409; return { error: 'Bad request' } }
  if (!ex) {
    const n = await first(env, 'SELECT COUNT(*) AS n FROM reminder_subs WHERE owner_key = ?', ownerKey);
    if ((n?.n || 0) >= MAX_DEVICES) { res.status = 400; return { error: 'Too many devices. Remove one first.' } }
  }
  await saveSubscription(env, ownerKey, u.id, null, sub, now);
  await saveAccountState(env, ownerKey, u.id, b, now);
  return { ok: 1, mode: 'account' };
}

async function accountDelete(req, env, b, res) {
  const u = await accountUser(req, env);
  if (!u) { res.status = 401; return { error: 'Sign in first.' } }
  const ownerKey = 'u:' + u.id, endpoint = String(b.endpoint || '').slice(0, 600);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM reminder_subs WHERE owner_key = ? AND endpoint = ?').bind(ownerKey, endpoint),
    env.DB.prepare('DELETE FROM reminder_state WHERE owner_key = ? AND NOT EXISTS (SELECT 1 FROM reminder_subs WHERE owner_key = ?)').bind(ownerKey, ownerKey)
  ]);
  return { ok: 1 };
}

async function guestRegister(req, env, b, res) {
  const ip = await clientIp(req, env);
  if (!(await allow(env, '', 'pushreg:' + (await sha(ip)).slice(0, 20), 20, 3600000))) { res.status = 429; return { error: 'Too many requests. Wait a minute and try again.' } }
  const sub = normalizeSub(b.sub);
  if (!sub) { res.status = 400; return { error: 'Bad request' } }
  const now = Date.now();
  const ex = await first(env, 'SELECT owner_key,user_id,guest_hash FROM reminder_subs WHERE endpoint = ?', sub.endpoint);
  if (ex && ex.user_id) { res.status = 400; return { error: 'Bad request' } }
  if (ex) {
    const old = bearer(req, b);
    if (!old || (await sha(old)) !== ex.guest_hash) { res.status = 409; return { error: 'Bad request' } }
  }
  const ownerKey = 'g:' + rnd(12), token = rnd(32), guestHash = await sha(token);
  const summary = cleanSummary(b.summary);
  const days = cleanDays(b.days) || cleanDays(b.summary?.days) || [0, 6];
  const tz = cleanTz(b.tz), lang = cleanLang(b.lang);
  const minute = cleanMinute(b.localMinute) ?? pushSlotMinute(ownerKey);
  const cap = cleanCap(b.maxPerWeek) ?? PUSH_MAX_WEEK;
  const next = nextReminderAt({ now, tz, days, localMinute: minute });
  const stmts = [];
  if (ex) {
    stmts.push(env.DB.prepare('DELETE FROM reminder_state WHERE owner_key = ?').bind(ex.owner_key));
    stmts.push(env.DB.prepare('DELETE FROM reminder_subs WHERE endpoint = ?').bind(sub.endpoint));
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO reminder_state(owner_key,next_due_at,tz,lang,local_minute,days,max_per_week,sent,ignored,counted,summary,summary_at,last_open_at,created,updated)
     VALUES(?,?,?,?,?,?,?,'[]',0,0,?,?,?,?,?)`
  ).bind(ownerKey, next, tz, lang, minute, JSON.stringify(days), cap, summary ? JSON.stringify(summary) : null, summary ? now : null, now, now, now));
  stmts.push(env.DB.prepare(
    'INSERT INTO reminder_subs(id,owner_key,user_id,guest_hash,endpoint,sub,active,created,updated) VALUES(?,?,?,?,?,?,1,?,?)'
  ).bind(rnd(16), ownerKey, null, guestHash, sub.endpoint, JSON.stringify(sub), now, now));
  await env.DB.batch(stmts);
  return { ok: 1, mode: 'guest', token };
}

async function guestUpdate(req, env, b, res) {
  const token = bearer(req, b);
  if (!token) { res.status = 401; return { error: 'Reminder setting not found.' } }
  const guestHash = await sha(token);
  const sub = await first(env, 'SELECT owner_key FROM reminder_subs WHERE guest_hash = ? LIMIT 1', guestHash);
  if (!sub) { res.status = 401; return { error: 'Reminder setting not found.' } }
  if (!(await allow(env, 'RL_WRITE', 'gpush:' + guestHash.slice(0, 20), 60))) { res.status = 429; return { error: 'Too many requests. Wait a minute and try again.' } }
  const st = await first(env, 'SELECT * FROM reminder_state WHERE owner_key = ?', sub.owner_key);
  if (!st) { res.status = 401; return { error: 'Reminder setting not found.' } }
  const now = Date.now();
  const tz = b.tz === undefined ? st.tz : cleanTz(b.tz);
  const lang = b.lang === undefined ? st.lang : cleanLang(b.lang);
  const minute = cleanMinute(b.localMinute) ?? st.local_minute;
  const days = cleanDays(b.days) || cleanDays(st.days) || [0, 6];
  const cap = cleanCap(b.maxPerWeek) ?? st.max_per_week;
  const summary = b.summary !== undefined ? cleanSummary(b.summary) : parseSummary(st.summary);
  const summaryAt = b.summary !== undefined ? now : st.summary_at;
  const daysText = JSON.stringify(days);
  const changed = st.tz !== tz || st.lang !== lang || st.local_minute !== minute || st.days !== daysText || st.max_per_week !== cap;
  const next = changed || !st.next_due_at || st.next_due_at < now - 86400000
    ? nextReminderAt({ now, tz, days, localMinute: minute })
    : st.next_due_at;
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE reminder_state SET next_due_at=?,tz=?,lang=?,local_minute=?,days=?,max_per_week=?,summary=?,summary_at=?,last_open_at=?,updated=? WHERE owner_key=?`
    ).bind(next, tz, lang, minute, daysText, cap, summary ? JSON.stringify(summary) : null, summaryAt, now, now, sub.owner_key),
    env.DB.prepare('UPDATE reminder_subs SET updated=? WHERE guest_hash=?').bind(now, guestHash)
  ]);
  return { ok: 1, mode: 'guest' };
}

async function guestDelete(req, env, b) {
  const token = bearer(req, b);
  if (!token) return { ok: 1 };
  const guestHash = await sha(token);
  const rows = await all(env, 'SELECT DISTINCT owner_key FROM reminder_subs WHERE guest_hash = ?', guestHash);
  if (!rows.length) return { ok: 1 };
  const stmts = [env.DB.prepare('DELETE FROM reminder_subs WHERE guest_hash = ?').bind(guestHash)];
  for (const r of rows) {
    stmts.push(env.DB.prepare('DELETE FROM reminder_state WHERE owner_key = ? AND NOT EXISTS (SELECT 1 FROM reminder_subs WHERE owner_key = ?)').bind(r.owner_key, r.owner_key));
  }
  await env.DB.batch(stmts);
  return { ok: 1 };
}

async function claim(req, env, b, res) {
  const u = await accountUser(req, env);
  if (!u) { res.status = 401; return { error: 'Sign in first.' } }
  const token = bearer(req, b);
  if (!token) { res.status = 401; return { error: 'Reminder setting not found.' } }
  const guestHash = await sha(token);
  const sub = await first(env, 'SELECT * FROM reminder_subs WHERE guest_hash = ? LIMIT 1', guestHash);
  if (!sub) return { ok: 1, claimed: 0 };
  const ownerKey = 'u:' + u.id, now = Date.now();
  const ex = await first(env, 'SELECT owner_key,user_id FROM reminder_subs WHERE endpoint = ?', sub.endpoint);
  if (ex && ex.user_id && ex.user_id !== u.id) { res.status = 400; return { error: 'Bad request' } }
  if (!ex || ex.owner_key !== ownerKey) {
    const n = await first(env, 'SELECT COUNT(*) AS n FROM reminder_subs WHERE owner_key = ?', ownerKey);
    if ((n?.n || 0) >= MAX_DEVICES) { res.status = 400; return { error: 'Too many devices. Remove one first.' } }
  }
  const gst = await first(env, 'SELECT * FROM reminder_state WHERE owner_key = ?', sub.owner_key);
  const ast = await first(env, 'SELECT owner_key,last_open_at FROM reminder_state WHERE owner_key = ?', ownerKey);
  const stmts = [];
  if (sub.owner_key !== ownerKey) {
    stmts.push(env.DB.prepare('DELETE FROM reminder_state WHERE owner_key = ? AND NOT EXISTS (SELECT 1 FROM reminder_subs WHERE owner_key = ? AND endpoint != ?)').bind(sub.owner_key, sub.owner_key, sub.endpoint));
  }
  stmts.push(env.DB.prepare('UPDATE reminder_subs SET owner_key=?,user_id=?,guest_hash=NULL,updated=? WHERE endpoint=?').bind(ownerKey, u.id, now, sub.endpoint));
  stmts.push(env.DB.prepare(
    `INSERT OR IGNORE INTO reminder_state(owner_key,next_due_at,tz,lang,local_minute,days,max_per_week,sent,ignored,counted,created,updated,last_open_at)
     VALUES(?,NULL,?,?,?,?,?,'[]',0,0,?,?,?)`
  ).bind(ownerKey, gst?.tz || 'UTC', gst?.lang || 'en', gst?.local_minute ?? pushSlotMinute(ownerKey), gst?.days || null, gst?.max_per_week || PUSH_MAX_WEEK, now, now, now));
  await env.DB.batch(stmts);
  if (ast) {
    await run(env, 'UPDATE reminder_state SET last_open_at=?,updated=? WHERE owner_key=?', now, now, ownerKey);
  } else {
    await saveAccountState(env, ownerKey, u.id, { tz: gst?.tz, lang: gst?.lang, localMinute: gst?.local_minute, maxPerWeek: gst?.max_per_week }, now);
  }
  return { ok: 1, claimed: 1 };
}

async function testSend(req, env, b, res) {
  const u = await accountUser(req, env);
  let ownerKey = '', rows = [];
  if (u) {
    ownerKey = 'u:' + u.id;
    rows = await all(env, 'SELECT endpoint,sub FROM reminder_subs WHERE owner_key = ? AND active = 1', ownerKey);
  } else {
    const token = bearer(req, b);
    if (!token) { res.status = 401; return { error: 'Sign in first.' } }
    const guestHash = await sha(token);
    rows = await all(env, 'SELECT endpoint,sub FROM reminder_subs WHERE guest_hash = ? AND active = 1', guestHash);
    ownerKey = 'g:' + guestHash.slice(0, 16);
  }
  if (!rows.length) { res.status = 404; return { error: 'Turn reminders on first.' } }
  if (!pushConfigured(env)) { res.status = 503; return { error: 'Reminders are not configured yet.' } }
  if (!(await allow(env, '', 'ptest:' + ownerKey, 1))) { res.status = 429; return { error: 'Wait a minute before sending another test.' } }
  const payload = JSON.stringify(buildTestReminder());
  let delivered = 0;
  const dead = [];
  for (const row of rows) {
    const r = await sendPush(env, row.sub, payload);
    if (r.ok) delivered++;
    else if (r.gone) dead.push(row.endpoint);
  }
  if (dead.length) {
    const stmts = dead.map(ep => env.DB.prepare('DELETE FROM reminder_subs WHERE endpoint = ?').bind(ep));
    await env.DB.batch(stmts);
  }
  return { ok: delivered > 0, delivered };
}

export async function handleReminderRoute(req, env, ctx, path) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!originAllowed(env, originOf(req))) return json({ error: 'Origin not allowed' }, 403);
  // Key the API bucket on the visitor IP when the request came through the Vercel proxy
  // (x-prepd-proxy + x-real-ip), not on the shared Vercel egress address.
  const ip = await clientIp(req, env);
  if (!(await allow(env, 'RL_API', 'rapi:' + (await sha(ip)).slice(0, 20), 300))) {
    return json({ error: 'Too many requests. Wait a minute and try again.' }, 429, { 'Retry-After': '60' });
  }
  const res = { status: 200 };
  const b = await readJson(req, res);
  if (!b) return json({ error: res.status === 413 ? 'Too large' : 'Bad request' }, res.status);
  try {
    let out;
    if (path === '/push/save') out = await accountSave(req, env, b, res);
    else if (path === '/push/delete') out = await accountDelete(req, env, b, res);
    else if (path === '/push/claim') out = await claim(req, env, b, res);
    else if (path === '/push/test') out = await testSend(req, env, b, res);
    else if (path === '/push/guest/register') out = await guestRegister(req, env, b, res);
    else if (path === '/push/guest/update') out = await guestUpdate(req, env, b, res);
    else if (path === '/push/guest/delete') out = await guestDelete(req, env, b);
    else return json({ error: 'Not found' }, 404);
    return json(out, res.status, res.status === 429 ? { 'Retry-After': '60' } : {});
  } catch (e) {
    console.error('reminder route failed', path, e && e.message);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
