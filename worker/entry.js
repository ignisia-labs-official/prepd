import handler from './index.js';
import { E } from './errors.js';
import { verifyTurnstile } from './turnstile.js';

const AUTH = new Set(['/auth/signin', '/auth/signup']);

// Check Turnstile on login and sign up before the existing handlers run.
export default {
  async fetch(req, env, ctx) {
    let path = '';
    try { path = new URL(req.url).pathname } catch { }
    if (req.method === 'POST' && AUTH.has(path)) {
      let b = {};
      try { b = JSON.parse(await req.clone().text()) } catch { }
      const ip = (req.headers.get('CF-Connecting-IP') || '').trim();
      const remoteIp = /^[0-9a-fA-F:.]{3,64}$/.test(ip) ? ip : 'x';
      try {
        await verifyTurnstile(env, b && typeof b === 'object' ? b.turnstile : '', remoteIp);
      } catch (e) {
        const status = e instanceof E ? e.s : 400;
        const msg = e instanceof E ? e.message : 'Something went wrong. Please try again.';
        return new Response(JSON.stringify({ error: msg }), {
          status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }
    }
    return handler.fetch(req, env, ctx);
  }
};
