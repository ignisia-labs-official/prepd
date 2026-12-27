import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_KEY, DAY_MS, MIN_AGE_MS, COOLDOWN_MS, MAX_COMMENT,
  normalizeFeedbackState, isOldEnough, shouldShowFeedback,
  markAskedFeedback, snoozeFeedback, normalizeRating, cleanComment, validateFeedback
} from '../feedback.js';

const NOW = 1_800_000_000_000;
const base = (o = {}) => ({
  now: NOW, available: true, asked: false, eligible: true,
  joinedAt: NOW - 7 * DAY_MS, account: 'Alice', local: null, ...o
});

test('constants match the seven-day ask and cooldown policy', () => {
  assert.equal(FEEDBACK_KEY, 'device_feedback');
  assert.equal(DAY_MS, 86400000);
  assert.equal(MIN_AGE_MS, 7 * 86400000);
  assert.equal(COOLDOWN_MS, 7 * 86400000);
  assert.equal(MAX_COMMENT, 500);
});

test('normalizes corrupt local state to safe defaults', () => {
  assert.deepEqual(normalizeFeedbackState(null), { user: '', askedAt: 0, hidden: false });
  assert.deepEqual(normalizeFeedbackState([]), { user: '', askedAt: 0, hidden: false });
  assert.deepEqual(normalizeFeedbackState('x'), { user: '', askedAt: 0, hidden: false });
  assert.deepEqual(normalizeFeedbackState({ user: 42, askedAt: 'x' }), { user: '', askedAt: 0, hidden: false });
  assert.deepEqual(normalizeFeedbackState({ user: ' Alice ', askedAt: -5 }), { user: 'alice', askedAt: 0, hidden: false });
  assert.deepEqual(normalizeFeedbackState({ user: 'x'.repeat(40), askedAt: Infinity }), { user: 'x'.repeat(20), askedAt: 0, hidden: false });
  assert.deepEqual(normalizeFeedbackState({ user: ' Bob ', askedAt: 123, hidden: false }), { user: 'bob', askedAt: 123, hidden: false });
  assert.deepEqual(normalizeFeedbackState({ user: ' Bob ', askedAt: 123, hidden: true }), { user: 'bob', askedAt: 123, hidden: true });
  assert.deepEqual(normalizeFeedbackState({ hidden: 'yes' }), { user: '', askedAt: 0, hidden: false });
});

test('legacy permanent-dismiss state is treated as dismissed 7 days ago', () => {
  assert.deepEqual(normalizeFeedbackState({ user: ' Alice ', askedAt: NOW - DAY_MS }), { user: 'alice', askedAt: 0, hidden: false });
  assert.equal(shouldShowFeedback(base({ local: { user: 'alice', askedAt: NOW - DAY_MS } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: 'alice', askedAt: NOW - 2 * DAY_MS } })), true);
});

test('account must be at least 7 days old', () => {
  assert.equal(isOldEnough(NOW - 7 * DAY_MS, NOW), true);
  assert.equal(isOldEnough(NOW - 7 * DAY_MS - 1, NOW), true);
  assert.equal(isOldEnough(NOW - 7 * DAY_MS + 1, NOW), false);
  assert.equal(isOldEnough(NOW + DAY_MS, NOW), false);
  assert.equal(isOldEnough(0, NOW), false);
  assert.equal(isOldEnough(NaN, NOW), false);
  assert.equal(isOldEnough(NOW - 8 * DAY_MS, Infinity), false);
  assert.equal(isOldEnough('123', NOW), false);
  assert.equal(isOldEnough(undefined, NOW), false);
});

test('shows only when available, not asked, eligible and old enough', () => {
  assert.equal(shouldShowFeedback(base()), true);
  for (const o of [
    { available: false }, { available: undefined }, { asked: true }, { eligible: false },
    { joinedAt: NOW - 7 * DAY_MS + 1 }, { joinedAt: NOW + DAY_MS }
  ]) {
    assert.equal(shouldShowFeedback(base(o)), false, JSON.stringify(o));
  }
  assert.equal(shouldShowFeedback(null), false);
  assert.equal(shouldShowFeedback('x'), false);
  assert.equal(shouldShowFeedback([]), false);
  assert.equal(shouldShowFeedback(base({ account: '' })), false);
  assert.equal(shouldShowFeedback(base({ account: '   ' })), false);
  assert.equal(shouldShowFeedback(base({ account: null })), false);
});

test('local snooze hides the prompt for 7 days and then shows it again', () => {
  const local = { user: 'alice', askedAt: NOW, hidden: false };
  assert.equal(shouldShowFeedback(base({ local })), false);
  assert.equal(shouldShowFeedback(base({ now: NOW + 6 * DAY_MS, local })), false);
  assert.equal(shouldShowFeedback(base({ now: NOW + 7 * DAY_MS, local })), true);
  assert.equal(shouldShowFeedback(base({ now: NOW + 30 * DAY_MS, local })), true);
  assert.equal(shouldShowFeedback(base({ now: NOW - DAY_MS, local })), false);
  assert.equal(shouldShowFeedback(base({ local: { user: 'bob', askedAt: NOW, hidden: false } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: 'ALICE', askedAt: NOW, hidden: false } })), false);
  assert.equal(shouldShowFeedback(base({ local: { user: 'alice', askedAt: 0, hidden: false } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: '', askedAt: NOW, hidden: false } })), true);
});

test('permanent hide blocks the same account forever and only that account', () => {
  const local = { user: 'alice', askedAt: NOW, hidden: true };
  assert.equal(shouldShowFeedback(base({ local })), false);
  assert.equal(shouldShowFeedback(base({ now: NOW + 365 * DAY_MS, local })), false);
  assert.equal(shouldShowFeedback(base({ local: { user: 'bob', askedAt: NOW, hidden: true } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: '', askedAt: NOW, hidden: true } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: 'alice', askedAt: 0, hidden: true } })), false);
});

test('snoozeFeedback stores the current account and time without hiding forever', () => {
  assert.deepEqual(snoozeFeedback(null, ' Alice ', NOW), { user: 'alice', askedAt: NOW, hidden: false });
  assert.deepEqual(snoozeFeedback({ user: 'alice', askedAt: NOW - DAY_MS, hidden: false }, 'alice', NOW), { user: 'alice', askedAt: NOW, hidden: false });
  assert.deepEqual(snoozeFeedback({ user: 'bob', askedAt: 1, hidden: true }, 'Carol', NOW), { user: 'carol', askedAt: NOW, hidden: false });
  const fallback = snoozeFeedback({}, 'dave', NaN);
  assert.equal(fallback.user, 'dave');
  assert.equal(fallback.hidden, false);
  assert.ok(fallback.askedAt > 0 && Number.isFinite(fallback.askedAt));
});

test('markAskedFeedback stores the current account, time and permanent hide flag', () => {
  assert.deepEqual(markAskedFeedback(null, ' Alice ', NOW), { user: 'alice', askedAt: NOW, hidden: true });
  assert.deepEqual(markAskedFeedback({ user: 'bob', askedAt: 1, hidden: false }, 'Carol', 0), { user: 'carol', askedAt: markAskedFeedback(null, 'x', 0).askedAt, hidden: true });
  const fallback = markAskedFeedback({}, 'dave', NaN);
  assert.equal(fallback.user, 'dave');
  assert.equal(fallback.hidden, true);
  assert.ok(fallback.askedAt > 0 && Number.isFinite(fallback.askedAt));
});

test('rating accepts integers 1 to 5 and rejects the rest', () => {
  for (let n = 1; n <= 5; n++) {
    assert.equal(normalizeRating(n), n);
    assert.equal(normalizeRating(String(n)), n);
  }
  for (const v of [0, 6, -1, 2.5, '2.5', 'word', '', '  ', NaN, Infinity, null, undefined, '3x']) {
    assert.equal(normalizeRating(v), 0, String(v));
  }
});

test('comment is cleaned, collapsed and capped at 500 characters', () => {
  assert.equal(cleanComment('  Hello\n\t  world  '), 'Hello world');
  assert.equal(cleanComment(null), '');
  assert.equal(cleanComment(undefined), '');
  assert.equal(cleanComment('a\u0000b\u001Fc'), 'abc');
  assert.equal(cleanComment('caf\u0065\u0301'), 'café');
  assert.equal(cleanComment('x'.repeat(600)).length, 500);
  assert.equal(cleanComment('  ' + 'y'.repeat(600) + '  ').length, 500);
});

test('validateFeedback requires a rating and makes the comment optional', () => {
  assert.deepEqual(validateFeedback({ rating: 4, comment: '  Nice  app ' }), {
    ok: true, value: { rating: 4, comment: 'Nice app' }
  });
  assert.deepEqual(validateFeedback({ rating: '5' }), {
    ok: true, value: { rating: 5, comment: '' }
  });
  for (const rating of [0, 6, 2.5, 'word', null, undefined]) {
    assert.deepEqual(validateFeedback({ rating }), { ok: false, error: 'Choose a star rating.' });
  }
  assert.deepEqual(validateFeedback(null), { ok: false, error: 'Choose a star rating.' });
});
