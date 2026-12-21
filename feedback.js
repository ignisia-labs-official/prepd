// feedback.js: pure policy for the one-time in-app feedback prompt.
// Device fallback state lives in IndexedDB appSettings key device_feedback.
export const FEEDBACK_KEY = 'device_feedback';
export const DAY_MS = 86400000;
export const MIN_AGE_MS = 7 * DAY_MS;
export const MAX_COMMENT = 500;

const positive = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const accountOf = v => (typeof v === 'string' ? v.trim().toLowerCase().slice(0, 20) : '');

export function normalizeFeedbackState(value) {
  const o = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return { user: accountOf(o.user), askedAt: positive(o.askedAt) };
}

export function isOldEnough(joinedAt, now) {
  if (typeof joinedAt !== 'number' || typeof now !== 'number') return false;
  if (!Number.isFinite(joinedAt) || !Number.isFinite(now)) return false;
  if (joinedAt <= 0 || now < joinedAt) return false;
  return now - joinedAt >= MIN_AGE_MS;
}

export function shouldShowFeedback(input) {
  const i = input && typeof input === 'object' && !Array.isArray(input) ? input : null;
  if (!i) return false;
  if (i.available !== true || i.asked === true || i.eligible !== true) return false;
  if (!isOldEnough(i.joinedAt, i.now)) return false;
  if (typeof i.account !== 'string' || !i.account.trim()) return false;
  const local = normalizeFeedbackState(i.local);
  if (local.askedAt > 0 && local.user === accountOf(i.account)) return false;
  return true;
}

export function markAskedFeedback(state, account, now) {
  return {
    user: accountOf(account),
    askedAt: typeof now === 'number' && Number.isFinite(now) && now > 0 ? now : Date.now()
  };
}

export function normalizeRating(v) {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? +v : NaN);
  if (!Number.isInteger(n) || n < 1 || n > 5) return 0;
  return n;
}

export function cleanComment(v) {
  return String(v ?? '').normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, MAX_COMMENT);
}

export function validateFeedback(input) {
  const i = input && typeof input === 'object' ? input : {};
  const rating = normalizeRating(i.rating);
  if (!rating) return { ok: false, error: 'Choose a star rating.' };
  return { ok: true, value: { rating, comment: cleanComment(i.comment) } };
}
