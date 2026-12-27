// In-app feedback status and submission. The user_feedback table is created by the owner's migration, not here.
// Only submitted feedback is permanent. Dismissals are temporary and live on the device.
import { E } from './errors.js';

const DAY = 86400000, MIN_AGE = 7 * DAY, MAX_COMMENT = 500;
const ACTIONS = new Set(['submitted', 'dismissed', 'declined']);
const noTable = e => /no such (?:table|column)/i.test(String(e?.message || e));
const fbBroken = e => noTable(e) || /user_feedback/i.test(String(e?.message || e));
const cleanComment = v => String(v ?? '').normalize('NFC')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/\s+/g, ' ').trim().slice(0, MAX_COMMENT);

export async function feedbackStatus(env, userId) {
  let joinedAt = 0;
  try {
    const u = await env.DB.prepare('SELECT created FROM users WHERE id=?').bind(userId).first();
    joinedAt = Number(u?.created) || 0;
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  let row = null, available = true;
  try {
    row = await env.DB.prepare('SELECT asked_at, action FROM user_feedback WHERE user_id=?').bind(userId).first();
  } catch (e) {
    if (!noTable(e)) throw e;
    available = false;
  }
  if (!available) return { available: false, asked: false, eligible: false, joinedAt };
  // Old dismissed/declined rows no longer block the prompt. Only submitted feedback is permanent.
  const asked = !!row && row.action === 'submitted';
  const eligible = !asked && joinedAt > 0 && Date.now() - joinedAt >= MIN_AGE;
  return { available: true, asked, eligible, joinedAt };
}

export async function feedbackSave(env, userId, body) {
  const action = String(body?.action || '');
  if (!ACTIONS.has(action)) throw new E('Bad request');
  // Dismissals are handled on the device for 7 days. Never store a permanent off flag for them.
  if (action !== 'submitted') return { ok: true, available: true, recorded: false };
  const rating = Number(body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new E('Choose a rating from 1 to 5.');
  const comment = cleanComment(body?.comment);
  try {
    // Replace an older dismissed/declined row, but keep the first submitted answer.
    const res = await env.DB.prepare('INSERT INTO user_feedback(user_id, asked_at, action, rating, comment) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET asked_at=excluded.asked_at, action=\'submitted\', rating=excluded.rating, comment=excluded.comment WHERE user_feedback.action <> \'submitted\'')
      .bind(userId, Date.now(), action, rating, comment).run();
    return { ok: true, available: true, recorded: (res?.meta?.changes ?? 0) > 0 };
  } catch (e) {
    if (!fbBroken(e)) throw e;
    return { ok: false, available: false, recorded: false };
  }
}

// Public review feed for the landing page. Only submitted reviews with 4 or 5 stars that belong
// to an account (username in users) are returned. No user id, email or other account data leaves.
const REVIEW_MAX = 12, REVIEW_DEFAULT = 6;
const REVIEW_OK = "f.action='submitted' AND f.rating>=4 AND f.rating<=5 AND COALESCE(TRIM(f.comment),'')<>'' AND COALESCE(TRIM(u.username),'')<>''";
const REVIEW_COLS = 'u.username AS username, f.rating AS rating, f.comment AS text';
const REVIEW_ORDER = ' ORDER BY f.asked_at DESC, f.user_id ASC LIMIT ?';

export async function publicReviews(env, opts = {}) {
  let limit = parseInt(opts.limit, 10);
  if (!Number.isFinite(limit)) limit = REVIEW_DEFAULT;
  limit = Math.min(REVIEW_MAX, Math.max(1, limit));
  let offset = 0;
  if (opts.cursor != null && opts.cursor !== '') {
    const raw = String(opts.cursor);
    if (!/^\d{1,6}$/.test(raw)) throw new E('Bad request');
    offset = Number(raw);
  }
  try {
    const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM user_feedback f JOIN users u ON u.id=f.user_id WHERE ' + REVIEW_OK).first())?.n || 0;
    const rows = await env.DB.prepare('SELECT ' + REVIEW_COLS + ' FROM user_feedback f JOIN users u ON u.id=f.user_id WHERE ' + REVIEW_OK + REVIEW_ORDER + ' OFFSET ?').bind(limit + 1, offset).all();
    const list = (rows.results || []).slice();
    const more = list.length > limit;
    if (more) list.length = limit;
    const reviews = list.map(r => ({ username: String(r.username), rating: Number(r.rating), text: String(r.text) }));
    return { reviews, total: Number(total), next: more ? String(offset + list.length) : null };
  } catch (e) {
    if (!fbBroken(e)) throw e;
    return { reviews: [], total: 0, next: null };
  }
}
