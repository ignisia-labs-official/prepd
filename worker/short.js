// Short channel links: count the visit in D1, then send the visitor to the app home "/".
// Writes happen only on GET /short/<channel> (or GET /short/hit?c=<channel>).
// Counts are read-only at GET /short/stats. A counting failure never blocks the redirect.
import { proxyBlocked, clientIp } from './net.js';

export const SHORT_CHANNELS = ['ig', 'tt', 'rd', 'quora', 'pin', 'bsky', 'x'];
const HOME = '/';
const DAY_MS = 86400000;
const DDL = 'CREATE TABLE IF NOT EXISTS short_hits(ch TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(ch, day))';
const READY = new WeakSet();

const json = (o, s = 200, extra = {}) => new Response(JSON.stringify(o), {
  status: s,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra
  }
});

async function ensureSchema(env) {
  const db = env && env.DB;
  if (!db) throw new Error('D1 binding missing');
  if (READY.has(db)) return;
  await db.prepare(DDL).run();
  READY.add(db);
}

const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

// The stats read is public, so it shares the 300/min per-visitor API budget (RL_API binding
// when present, otherwise a fixed in-memory window). A limited caller gets 429, no data.
const RL_MEM = new Map(), RL_LIMIT = 300, RL_WINDOW = 60000;
async function statsAllowed(req, env) {
  let ip = 'x';
  try { ip = await clientIp(req, env) } catch { }
  const key = 'api:' + ip;
  const b = env && env.RL_API;
  if (b && typeof b.limit === 'function') {
    try { const r = await b.limit({ key }); if (r && typeof r.success === 'boolean') return r.success } catch { }
  }
  const w = Math.floor(Date.now() / RL_WINDOW);
  let e = RL_MEM.get(key);
  if (!e || e.w < w) { RL_MEM.delete(key); e = { n: 0, w }; RL_MEM.set(key, e) }
  const ok = (++e.n) <= RL_LIMIT;
  if (RL_MEM.size > 2000) { for (const [k, v] of RL_MEM) if (v.w < w) RL_MEM.delete(k); while (RL_MEM.size > 2000) RL_MEM.delete(RL_MEM.keys().next().value) }
  return ok;
}

async function bump(env, ch, now) {
  const day = dayOf(now);
  const sql = 'INSERT INTO short_hits(ch,day,n) VALUES(?,?,1) ON CONFLICT(ch,day) DO UPDATE SET n=n+1';
  try {
    await ensureSchema(env);
    await env.DB.prepare(sql).bind(ch, day).run();
  } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    READY.delete(env.DB);
    await ensureSchema(env);
    await env.DB.prepare(sql).bind(ch, day).run();
  }
}

async function readCounts(env, now) {
  const sql = 'SELECT ch, day, n FROM short_hits';
  let res;
  try {
    await ensureSchema(env);
    res = await env.DB.prepare(sql).bind().all();
  } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    READY.delete(env.DB);
    await ensureSchema(env);
    res = await env.DB.prepare(sql).bind().all();
  }
  const rows = (res && res.results) || [];
  const totals = {}, today = {}, last7Days = {};
  for (const ch of SHORT_CHANNELS) { totals[ch] = 0; today[ch] = 0; last7Days[ch] = 0; }
  const todayKey = dayOf(now);
  const days = new Set();
  for (let i = 0; i < 7; i++) days.add(dayOf(now - i * DAY_MS));
  for (const r of rows) {
    const ch = String(r.ch), n = Number(r.n) || 0;
    if (!(ch in totals)) continue;
    totals[ch] += n;
    if (r.day === todayKey) today[ch] += n;
    if (days.has(r.day)) last7Days[ch] += n;
  }
  return {
    ok: true,
    updatedAt: new Date(now).toISOString(),
    redirectTo: HOME,
    timezone: 'UTC',
    channels: SHORT_CHANNELS,
    totals,
    today,
    last7Days
  };
}

export async function handleShort(req, env) {
  const method = String(req.method || 'GET').toUpperCase();
  let u;
  try { u = new URL(req.url); } catch { return json({ error: 'Bad request' }, 400); }
  const path = u.pathname;

  if (path === '/short/stats') {
    if (method !== 'GET' && method !== 'HEAD') return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });
    if (!(await statsAllowed(req, env))) return json({ error: 'Too many requests. Wait a minute and try again.' }, 429, { 'Retry-After': '60' });
    try { return json(await readCounts(env, Date.now())); }
    catch { return json({ error: 'Counts are unavailable.' }, 503); }
  }

  let ch = '';
  if (path === '/short/hit') ch = String(u.searchParams.get('c') || '').trim().toLowerCase();
  else if (path.startsWith('/short/')) ch = path.slice('/short/'.length).replace(/\/+$/, '').toLowerCase();
  if (!SHORT_CHANNELS.includes(ch)) return json({ error: 'Unknown channel' }, 404);
  if (method !== 'GET' && method !== 'HEAD') return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });

  // The Vercel proxy adds x-prepd-proxy. Direct calls without it cannot add hits.
  if (await proxyBlocked(req, env)) return json({ error: 'Forbidden' }, 403);

  if (method === 'GET') {
    try { await bump(env, ch, Date.now()); }
    catch (e) { console.error('short hit failed:', e && e.message); }
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: HOME,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    }
  });
}
