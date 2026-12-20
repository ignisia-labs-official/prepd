// inviteNudge.js: pure policy for the weekly "Invite a friend" prompt.
// Prompt state lives only on this device (IndexedDB appSettings key device_inviteNudge).
export const INVITE_NUDGE_KEY = 'device_inviteNudge';
export const DAY_MS = 86400000;
export const SNOOZE_MS = 7 * DAY_MS;
export const INVITE_WINDOW_MS = 7 * DAY_MS;

const positive = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function normalizeInviteNudge(value) {
  const o = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    disabled: o.disabled === true,
    snoozeUntil: positive(o.snoozeUntil),
    lastSharedAt: positive(o.lastSharedAt)
  };
}

export function shouldShowInviteNudge(input) {
  const i = input && typeof input === 'object' ? input : {};
  if (!i.enabled || !i.signedIn || i.blocked) return false;
  const now = i.now;
  if (typeof now !== 'number' || !Number.isFinite(now)) return false;
  const state = normalizeInviteNudge(i);
  if (state.disabled) return false;
  if (state.snoozeUntil > now) return false;
  const joinedAt = positive(i.joinedAt);
  if (!joinedAt || now - joinedAt <= DAY_MS) return false;
  const lastInviteAt = positive(i.lastInviteAt);
  if (lastInviteAt && now - lastInviteAt < INVITE_WINDOW_MS) return false;
  if (state.lastSharedAt && now - state.lastSharedAt < INVITE_WINDOW_MS) return false;
  return true;
}

export function snoozeInviteNudge(state, now) {
  return { ...normalizeInviteNudge(state), snoozeUntil: (Number.isFinite(now) ? now : Date.now()) + SNOOZE_MS };
}

export function markSharedInviteNudge(state, now) {
  return { ...normalizeInviteNudge(state), lastSharedAt: Number.isFinite(now) ? now : Date.now() };
}

export function setDisabledInviteNudge(state, disabled) {
  return { ...normalizeInviteNudge(state), disabled: disabled === true };
}
