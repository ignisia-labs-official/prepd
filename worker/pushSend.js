import webpush from 'web-push';

const PUSH_EXACT = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']);
const PUSH_SUFFIX = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

// Only known Web Push services may be contacted. This also keeps the Worker from becoming an SSRF proxy.
export function normalizeSub(sub) {
  let s = sub;
  if (typeof s === 'string') {
    try { s = JSON.parse(s) } catch { return null }
  }
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const endpoint = typeof s.endpoint === 'string' ? s.endpoint : '';
  if (!endpoint || endpoint.length > 600) return null;
  let u;
  try { u = new URL(endpoint) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || u.pathname.length < 2) return null;
  const host = u.hostname.toLowerCase();
  if (!PUSH_EXACT.has(host) && !PUSH_SUFFIX.some(x => host.endsWith(x))) return null;
  const k = s.keys && typeof s.keys === 'object' ? s.keys : {};
  const p256dh = typeof k.p256dh === 'string' ? k.p256dh : '';
  const auth = typeof k.auth === 'string' ? k.auth : '';
  if (!/^[A-Za-z0-9_\-+/=]{16,300}$/.test(p256dh) || !/^[A-Za-z0-9_\-+/=]{8,300}$/.test(auth)) return null;
  return { endpoint, keys: { p256dh, auth } };
}

export function pushConfigured(env) {
  return !!(env && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

export function vapidDetails(env) {
  return {
    subject: String(env.VAPID_SUBJECT || 'https://go-prepd.vercel.app').slice(0, 200),
    publicKey: String(env.VAPID_PUBLIC_KEY || ''),
    privateKey: String(env.VAPID_PRIVATE_KEY || '')
  };
}

export async function sendPush(env, sub, payload) {
  const s = normalizeSub(sub);
  if (!s) return { ok: false, status: 0, gone: true };
  if (!pushConfigured(env)) return { ok: false, status: 0, gone: false, config: true };
  try {
    const v = vapidDetails(env);
    webpush.setVapidDetails(v.subject, v.publicKey, v.privateKey);
    const r = await webpush.sendNotification(s, String(payload), { TTL: 3600, urgency: 'normal', timeout: 8000 });
    return { ok: true, status: Number(r && r.statusCode) || 201 };
  } catch (e) {
    const status = Number(e && e.statusCode) || 0;
    return { ok: false, status, gone: status === 404 || status === 410 };
  }
}
