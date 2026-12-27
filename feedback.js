// feedback.js: pure policy for the in-app feedback prompt.
// Device state lives in IndexedDB appSettings key device_feedback as { user, askedAt, hidden }.
// Close or "Not now" snoozes the prompt for 7 days. Giving feedback or "Don’t show this again" hides it forever.
export const FEEDBACK_KEY = 'device_feedback';
export const DAY_MS = 86400000;
export const MIN_AGE_MS = 7 * DAY_MS;
export const COOLDOWN_MS = 7 * DAY_MS;
export const MAX_COMMENT = 500;

const positive = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const accountOf = v => (typeof v === 'string' ? v.trim().toLowerCase().slice(0, 20) : '');

export function normalizeFeedbackState(value) {
  const o = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const user = accountOf(o.user), askedAt = positive(o.askedAt);
  // Legacy state { user, askedAt } treated every dismissal as permanent. Treat that old value as a
  // dismissal from 7 days ago so those users see the prompt again on the next eligible open.
  if (!Object.prototype.hasOwnProperty.call(o, 'hidden') && askedAt > 0) {
    return { user, askedAt: 0, hidden: false };
  }
  return { user, askedAt, hidden: o.hidden === true };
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
  const sameUser = local.user === accountOf(i.account);
  if (sameUser && local.hidden === true) return false;
  if (sameUser && local.askedAt > 0 && i.now - local.askedAt < COOLDOWN_MS) return false;
  return true;
}

// Permanent hide: used after feedback is submitted and by "Don’t show this again".
export function markAskedFeedback(state, account, now) {
  return {
    user: accountOf(account),
    askedAt: typeof now === 'number' && Number.isFinite(now) && now > 0 ? now : Date.now(),
    hidden: true
  };
}

// Temporary hide: close or "Not now" brings the prompt back after 7 days.
export function snoozeFeedback(state, account, now) {
  const prev = normalizeFeedbackState(state), user = accountOf(account);
  return {
    user,
    askedAt: typeof now === 'number' && Number.isFinite(now) && now > 0 ? now : Date.now(),
    hidden: prev.user === user && prev.hidden === true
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
