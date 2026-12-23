// Network helpers: derive the visitor IP and read request bodies safely.
import { E } from './errors.js';

const IP_RE = /^[0-9a-fA-F:.]{3,64}$/;
export const isIp = s => IP_RE.test(String(s || '').trim());

function rightMostIp(v) {
  const a = String(v || '').split(',').map(s => s.trim()).filter(Boolean);
  for (let i = a.length - 1; i >= 0; i--) if (isIp(a[i])) return a[i];
  return '';
}

// Compare two strings in constant time by hashing both to a fixed length first.
async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(String(a))),
    crypto.subtle.digest('SHA-256', enc.encode(String(b)))
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

// When PROXY_SECRET is set, only requests that carry the matching proxy header may reach the Worker.
export async function proxyBlocked(req, env) {
  const secret = String(env?.PROXY_SECRET || '');
  if (!secret) return false;
  const got = String(req.headers.get('x-prepd-proxy') || '');
  if (!got) return true;
  return !(await safeEqual(secret, got));
}

// Client IP for rate limits and Turnstile. Vercel's forwarded visitor headers are trusted only
// when the request carries the matching PROXY_SECRET; otherwise the Cloudflare-set address is
// used, so forged forwarding headers can never pick a rate-limit bucket or Turnstile remoteip.
export async function clientIp(req, env) {
  const secret = String(env?.PROXY_SECRET || '');
  if (secret) {
    const got = String(req.headers.get('x-prepd-proxy') || '');
    if (got && await safeEqual(secret, got)) {
      const real = (req.headers.get('x-real-ip') || '').trim();
      if (isIp(real)) return real;
      const xff = rightMostIp(req.headers.get('x-forwarded-for'));
      if (xff) return xff;
    }
  }
  const cf = (req.headers.get('CF-Connecting-IP') || '').trim();
  return isIp(cf) ? cf : 'x';
}

// Read a request body as UTF-8 text, counting bytes and stopping at max. Rejects with 413 when too large.
export async function readLimitedText(req, max) {
  const cl = req.headers.get('Content-Length');
  if (cl != null && cl !== '' && Number(cl) > max) throw new E('Too large', 413);
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      n += value.byteLength;
      if (n > max) {
        try { await reader.cancel(); } catch { }
        throw new E('Too large', 413);
      }
      chunks.push(value);
    }
  } finally {
    try { reader.releaseLock(); } catch { }
  }
  const buf = new Uint8Array(n);
  let off = 0;
  for (const ch of chunks) { buf.set(ch, off); off += ch.byteLength; }
  return new TextDecoder().decode(buf);
}
