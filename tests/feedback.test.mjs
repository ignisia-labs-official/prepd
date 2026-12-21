import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_KEY, DAY_MS, MIN_AGE_MS, MAX_COMMENT,
  normalizeFeedbackState, isOldEnough, shouldShowFeedback,
  markAskedFeedback, normalizeRating, cleanComment, validateFeedback
} from '../feedback.js';

const NOW = 1_800_000_000_000;
const base = (o = {}) => ({
  now: NOW, available: true, asked: false, eligible: true,
  joinedAt: NOW - 7 * DAY_MS, account: 'Alice', local: null, ...o
});

test('constants match the seven-day one-ask policy', () => {
  assert.equal(FEEDBACK_KEY, 'device_feedback');
  assert.equal(DAY_MS, 86400000);
  assert.equal(MIN_AGE_MS, 7 * 86400000);
  assert.equal(MAX_COMMENT, 500);
});

test('normalizes corrupt local state to safe defaults', () => {
  assert.deepEqual(normalizeFeedbackState(null), { user: '', askedAt: 0 });
  assert.deepEqual(normalizeFeedbackState([]), { user: '', askedAt: 0 });
  assert.deepEqual(normalizeFeedbackState('x'), { user: '', askedAt: 0 });
  assert.deepEqual(normalizeFeedbackState({ user: 42, askedAt: 'x' }), { user: '', askedAt: 0 });
  assert.deepEqual(normalizeFeedbackState({ user: ' Alice ', askedAt: -5 }), { user: 'alice', askedAt: 0 });
  assert.deepEqual(normalizeFeedbackState({ user: 'x'.repeat(40), askedAt: Infinity }), { user: 'x'.repeat(20), askedAt: 0 });
  assert.deepEqual(normalizeFeedbackState({ user: ' Bob ', askedAt: 123 }), { user: 'bob', askedAt: 123 });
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

test('local fallback blocks the same account only', () => {
  assert.equal(shouldShowFeedback(base({ local: { user: 'alice', askedAt: 500 } })), false);
  assert.equal(shouldShowFeedback(base({ local: { user: 'ALICE', askedAt: 500 } })), false);
  assert.equal(shouldShowFeedback(base({ local: { user: 'bob', askedAt: 500 } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: 'alice', askedAt: 0 } })), true);
  assert.equal(shouldShowFeedback(base({ local: { user: '', askedAt: 500 } })), true);
});

test('markAskedFeedback stores the current account and time', () => {
  assert.deepEqual(markAskedFeedback(null, ' Alice ', NOW), { user: 'alice', askedAt: NOW });
  assert.deepEqual(markAskedFeedback({ user: 'bob', askedAt: 1 }, 'Carol', 0), { user: 'carol', askedAt: markAskedFeedback(null, 'x', 0).askedAt });
  const fallback = markAskedFeedback({}, 'dave', NaN);
  assert.equal(fallback.user, 'dave');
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
