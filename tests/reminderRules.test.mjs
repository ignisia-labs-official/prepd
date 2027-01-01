import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, DAY, dateKey, weekdayOf, addDaysKey, addEvent, lastPlanAt, dayWeights, usualDays, decide, settleIgnored } from '../reminders.mjs';

test('date helpers ignore invalid timestamps and fall back from invalid time zones', () => {
  assert.equal(dateKey(NaN, 'UTC'), '');
  assert.equal(dateKey('not-a-time', 'UTC'), '');
  assert.equal(dateKey(undefined, 'UTC'), '');
  assert.equal(weekdayOf(null, 'UTC'), -1);
  assert.equal(dateKey(0, 'Not/AZone'), '1970-01-01');
  assert.doesNotThrow(() => dayWeights({ ev: { plan: [null, 'x', {}, NaN, 0] } }, Date.now(), 'UTC'));
});

test('calendar day arithmetic does not skip or repeat days across DST dates', () => {
  assert.equal(addDaysKey('2026-03-08', 1), '2026-03-09');
  assert.equal(addDaysKey('2026-11-01', 1), '2026-11-02');
  assert.equal(addDaysKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysKey('2026-02-29', 1), '');
  assert.equal(addDaysKey('bad', 1), '');
  assert.equal(addDaysKey('2026-01-31', 1), '2026-02-01');
});

test('decide and settleIgnored tolerate malformed habit and reminder state', () => {
  const now = Date.UTC(2026, 11, 20, 10); // Sunday
  const h = { tz: 'UTC', ev: { plan: [null, 'bad', {}, NaN, now - 3 * DAY] }, rem: { sent: ['bad', null, NaN, now - 40 * DAY] }, lastCheckin: 'bad' };
  const d = decide({ h, now, tz: 'UTC', upcoming3: 0, pantryCount: 2 });
  assert.equal(d.send, true);
  assert.equal(d.type, 'both');
  assert.equal(decide({ h, now: 'bad', tz: 'UTC', upcoming3: 0 }).send, false);
  assert.deepEqual(usualDays(null, now, 'UTC'), [0, 6]);
  assert.deepEqual(settleIgnored({ sent: ['bad', null, 1000], ignored: 'bad', counted: null }, 'bad', now), { ignored: 1, counted: 1000 });
  assert.doesNotThrow(() => decide({ h: { tz: 'UTC', rem: { sent: 'junk' } }, now, upcoming3: 2, pantryCount: 0 }));
});

test('lastPlanAt keeps the latest plan timestamp only', () => {
  const now = Date.UTC(2026, 11, 20, 10);
  assert.equal(lastPlanAt({ ev: { plan: [now - 5 * DAY, now - 2 * DAY, 'bad'], grocery: now, checkin: now + HOUR } }), now - 2 * DAY);
  // Older saved data may hold one scalar timestamp instead of an array.
  assert.equal(lastPlanAt({ ev: { plan: now - DAY, grocery: now } }), now - DAY);
  assert.equal(lastPlanAt({ ev: { plan: 'bad', grocery: now } }), 0);
  assert.equal(lastPlanAt(null), 0);
});

test('addEvent ignores bad timestamps and repairs malformed event lists', () => {
  const h = { ev: { plan: 'bad' } };
  addEvent(h, 'plan', NaN, 'UTC');
  assert.equal(h.ev.plan, 'bad');
  const ts = Date.UTC(2026, 11, 20, 10);
  addEvent(h, 'plan', ts, 'UTC');
  assert.deepEqual(h.ev.plan, [ts]);
  addEvent(h, 'plan', ts + HOUR, 'UTC');
  assert.equal(h.ev.plan.length, 1);
});
