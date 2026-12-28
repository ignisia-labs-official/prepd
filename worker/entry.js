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

const fail = (status, msg) => new Response(JSON.stringify({ error: msg }), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
});

// Public read of 4 and 5 star reviews with a username. GET only, no account needed.
async function reviewsRead(req, env) {
  const o = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const cors = o && allowed.includes(o) ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {};
  const sec = { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...cors };
  if (await proxyBlocked(req, env)) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...sec, 'Cache-Control': 'no-store' } });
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
