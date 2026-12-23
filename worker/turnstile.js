import { E } from './errors.js';

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Verify a Turnstile token. Fails closed when TURNSTILE_SECRET is not configured.
// Local development and tests can set TURNSTILE_OPTIONAL=1 to skip the check.
export async function verifyTurnstile(env, token, remoteIp) {
  const secret = String(env?.TURNSTILE_SECRET || '').trim();
  if (!secret) {
    if (env?.TURNSTILE_OPTIONAL === '1') return;
    throw new E('Bot check isn’t configured.', 503);
  }
  const t = String(token || '').trim();
  if (!t || t.length > 2048) throw new E('Complete the bot check and try again.', 400);
  const body = new URLSearchParams({ secret, response: t });
  if (remoteIp && remoteIp !== 'x') body.set('remoteip', remoteIp);
  let j;
  try {
    const r = await fetch(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    j = await r.json();
  } catch {
    throw new E('Couldn’t verify the bot check. Try again.', 502);
  }
  if (!j || j.success !== true) throw new E('The bot check failed. Reload and try again.', 400);
}
