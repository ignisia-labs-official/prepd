import handler from './index.js';
import { E } from './errors.js';
import { verifyTurnstile } from './turnstile.js';
import { publicReviews } from './feedback.js';
import { proxyBlocked, clientIp, readLimitedText } from './net.js';
import { handleReminderRoute, PUSH_PATHS } from './remindersApi.js';
import { runReminders } from './reminders.js';
import { handleShort } from './short.js';

const AUTH = new Set(['/auth/signin', '/auth/signup']);
const AUTH_BODY_MAX = 65536;
const RL_MEM = new Map();
const RL_LIMIT = 300, RL_WINDOW = 60000;

const fail = (status, msg) => new Response(JSON.stringify({ error: msg }), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Strict-Transport-Security': 'max-age=63072000'
  }
});

// Rate limit for the public GET routes handled here and before handler.fetch, so they count
// against the same 300/min per-visitor API budget as every other route. Uses the RL_API
// binding when it exists, otherwise a fixed in-memory window like the main handler.
export async function apiAllowed(req, env) {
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

// Public read of 4 and 5 star reviews with a username. GET only, no account needed.
async function reviewsRead(req, env) {
  const o = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const cors = o && allowed.includes(o) ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {};
  const sec = { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=63072000', ...cors };
  if (await proxyBlocked(req, env)) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...sec, 'Cache-Control': 'no-store' } });
  if (!(await apiAllowed(req, env))) return new Response(JSON.stringify({ error: 'Too many requests. Wait a minute and try again.' }), { status: 429, headers: { ...sec, 'Cache-Control': 'no-store', 'Retry-After': '60' } });
  const u = new URL(req.url);
  try {
    const out = await publicReviews(env, { cursor: u.searchParams.get('cursor'), limit: u.searchParams.get('limit') });
    return new Response(JSON.stringify(out), { status: 200, headers: { ...sec, 'Cache-Control': 'public, max-age=60' } });
  } catch (e) {
    const bad = e instanceof E && e.s === 400;
    return new Response(JSON.stringify(bad ? { error: 'Bad request' } : { reviews: [], total: 0, next: null }), { status: bad ? 400 : 200, headers: { ...sec, 'Cache-Control': 'no-store' } });
  }
}

// Check Turnstile on login and sign up before the existing handlers run.
export default {
  async fetch(req, env, ctx) {
    let path = '';
    try { path = new URL(req.url).pathname } catch { }
    if (path === '/reviews/public' && req.method === 'GET') return reviewsRead(req, env);
    if (path.startsWith('/short/')) return handleShort(req, env);
    if (req.method === 'POST') {
      if (await proxyBlocked(req, env)) return fail(403, 'Forbidden');
      if (PUSH_PATHS.has(path)) return handleReminderRoute(req, env, ctx, path);
      if (AUTH.has(path)) {
        try {
          // Read a capped copy so the handler can still read the original body.
          let b = {};
          try { b = JSON.parse(await readLimitedText(req.clone(), AUTH_BODY_MAX)) } catch (e) {
            if (e instanceof E && e.s === 413) return fail(413, 'Too large');
          }
          const remoteIp = await clientIp(req, env);
          await verifyTurnstile(env, b && typeof b === 'object' ? b.turnstile : '', remoteIp);
        } catch (e) {
          const status = e instanceof E ? e.s : 400;
          const msg = e instanceof E ? e.message : 'Something went wrong. Please try again.';
          return fail(status, msg);
        }
      }
    }
    return handler.fetch(req, env, ctx);
  },

  // Cron Trigger entry. Runs every 5 minutes from the trigger in wrangler.toml.
  async scheduled(controller, env, ctx) {
    const now = controller && Number.isFinite(controller.scheduledTime) ? controller.scheduledTime : Date.now();
    const result = await runReminders(env, { now });
    console.log('reminders run', JSON.stringify(result));
    return result;
  }
};
