import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INVITE_NUDGE_KEY, DAY_MS, SNOOZE_MS,
  normalizeInviteNudge, shouldShowInviteNudge,
  snoozeInviteNudge, markSharedInviteNudge, setDisabledInviteNudge
} from '../inviteNudge.js';

const NOW = 1_800_000_000_000;
const base = (o = {}) => ({
  now: NOW, enabled: true, signedIn: true, blocked: false,
  joinedAt: NOW - 2 * DAY_MS, lastInviteAt: 0, lastSharedAt: 0,
  disabled: false, snoozeUntil: 0, ...o
});

test('uses a device-only key and safe defaults for corrupt state', () => {
  assert.equal(INVITE_NUDGE_KEY, 'device_inviteNudge');
  assert.deepEqual(normalizeInviteNudge(null), { disabled: false, snoozeUntil: 0, lastSharedAt: 0 });
  assert.deepEqual(
    normalizeInviteNudge({ disabled: 'yes', snoozeUntil: -5, lastSharedAt: 'x' }),
    { disabled: false, snoozeUntil: 0, lastSharedAt: 0 }
  );
  assert.deepEqual(
    normalizeInviteNudge({ disabled: true, snoozeUntil: Infinity, lastSharedAt: NaN }),
    { disabled: true, snoozeUntil: 0, lastSharedAt: 0 }
  );
});

test('shows only for enabled, signed-in, unblocked users', () => {
  assert.equal(shouldShowInviteNudge(base()), true);
  for (const o of [{ enabled: false }, { signedIn: false }, { blocked: true }]) {
    assert.equal(shouldShowInviteNudge(base(o)), false);
  }
  assert.equal(shouldShowInviteNudge(null), false);
});

test('requires a valid signup time more than one day ago', () => {
  for (const j of [0, undefined, NaN, NOW + DAY_MS, NOW - DAY_MS]) {
    assert.equal(shouldShowInviteNudge(base({ joinedAt: j })), false);
  }
  assert.equal(shouldShowInviteNudge(base({ joinedAt: NOW - DAY_MS - 1 })), true);
});

test('hides when a friend joined or a link was shared in the past week', () => {
  assert.equal(shouldShowInviteNudge(base({ lastInviteAt: NOW - 6 * DAY_MS })), false);
  assert.equal(shouldShowInviteNudge(base({ lastSharedAt: NOW - 6 * DAY_MS })), false);
  assert.equal(shouldShowInviteNudge(base({ lastSharedAt: NOW - 7 * DAY_MS })), true);
  assert.equal(shouldShowInviteNudge(base({ lastSharedAt: NOW - 7 * DAY_MS - 1 })), true);
  assert.equal(shouldShowInviteNudge(base({ lastInviteAt: NOW - 7 * DAY_MS })), true);
});

test('snooze hides until it expires and disabled is permanent', () => {
  assert.equal(shouldShowInviteNudge(base({ snoozeUntil: NOW + 1 })), false);
  assert.equal(shouldShowInviteNudge(base({ snoozeUntil: NOW })), true);
  assert.equal(shouldShowInviteNudge(base({ disabled: true })), false);
  assert.equal(shouldShowInviteNudge(base({ disabled: true, snoozeUntil: 0, lastInviteAt: 0, lastSharedAt: 0 })), false);
});

test('state helpers change one field and preserve the rest', () => {
  const s = { disabled: true, snoozeUntil: 50, lastSharedAt: 25 };
  assert.equal(SNOOZE_MS, 7 * DAY_MS);
  assert.deepEqual(snoozeInviteNudge(s, NOW), { disabled: true, snoozeUntil: NOW + SNOOZE_MS, lastSharedAt: 25 });
  assert.deepEqual(markSharedInviteNudge(s, NOW), { disabled: true, snoozeUntil: 50, lastSharedAt: NOW });
  assert.deepEqual(setDisabledInviteNudge(s, false), { disabled: false, snoozeUntil: 50, lastSharedAt: 25 });
  assert.deepEqual(snoozeInviteNudge({ disabled: 'x', snoozeUntil: -1 }, NOW), { disabled: false, snoozeUntil: NOW + SNOOZE_MS, lastSharedAt: 0 });
});
