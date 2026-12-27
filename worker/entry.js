import handler from './index.js';
import { E } from './errors.js';
import { verifyTurnstile } from './turnstile.js';
import { proxyBlocked, clientIp, readLimitedText } from './net.js';
import { handleReminderRoute, PUSH_PATHS } from './remindersApi.js';
import { runReminders } from './reminders.js';

const AUTH = new Set(['/auth/signin', '/auth/signup']);
const AUTH_BODY_MAX = 65536;

const fail = (status, msg) => new Response(JSON.stringify({ error: msg }), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
});

// Check Turnstile on login and sign up before the existing handlers run.
export default {
  async fetch(req, env, ctx) {
    let path = '';
    try { path = new URL(req.url).pathname } catch { }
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

  // Cron Trigger entry. Stage 1 deploys with no trigger; Stage 2 adds the 5-minute schedule.
  async scheduled(controller, env, ctx) {
    const now = controller && Number.isFinite(controller.scheduledTime) ? controller.scheduledTime : Date.now();
    const result = await runReminders(env, { now });
    console.log('reminders run', JSON.stringify(result));
    return result;
  }
};
