// referral.js: invite memory, public shared-plan loading, and live reward state.
import * as cloud from './cloud.js';

export const THEMES = [{ id: 'peach', name: 'Peach' }, { id: 'cream', name: 'Cream' }, { id: 'ember', name: 'Ember' }];
const THEME_IDS = new Set(THEMES.map(t => t.id));
const INVITE_KEY = 'prepd_invite', DEVICE_KEY = 'prepd_device_id', THEME_KEY = 'prepd_theme';
const WEEK = 7 * 864e5, CODE_RE = /^[A-Z0-9]{8}$/, DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/;
const mem = new Map();
let on = false, lastStatus = null, lastConfirmed = 0, lastPlan = null;

const lsGet = key => {
  try { return localStorage.getItem(key) } catch { return mem.has(key) ? mem.get(key) : null }
};
const lsSet = (key, value) => {
  try { localStorage.setItem(key, value); mem.delete(key) } catch { mem.set(key, value) }
};
const lsDel = key => {
  mem.delete(key);
  try { localStorage.removeItem(key) } catch { }
};
const parse = raw => { try { return JSON.parse(raw) } catch { return null } };
const inviteStore = () => {
  const v = parse(lsGet(INVITE_KEY));
  if (!v || typeof v !== 'object' || !CODE_RE.test(String(v.first || '')) || !CODE_RE.test(String(v.last || ''))) return null;
  const at = +v.at;
  if (!Number.isFinite(at) || at <= 0) return null;
  return { first: String(v.first), last: String(v.last), at };
};
const liveInvite = () => {
  const v = inviteStore();
  if (!v || Date.now() - v.at > WEEK) return null;
  return v;
};
const storeInvite = code => {
  const prev = liveInvite();
  lsSet(INVITE_KEY, JSON.stringify({ first: prev ? prev.first : code, last: code, at: Date.now() }));
};

export async function init() {
  try { on = await cloud.referralFlag() === true } catch { on = false }
  if (on) deviceId();
  return on;
}

export function isOn() { return on }

export function deviceId() {
  try {
    const cur = localStorage.getItem(DEVICE_KEY);
    if (cur && DEVICE_RE.test(cur)) return cur;
    let id = '';
    try { id = crypto.randomUUID() } catch { }
    if (!DEVICE_RE.test(id)) {
      const bytes = new Uint8Array(18);
      if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      id = Array.from(bytes, b => String.fromCharCode(65 + (b % 26))).join('');
    }
    if (!DEVICE_RE.test(id)) return '';
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch { return '' }
}

function urlInviteCode() {
  try { return (new URLSearchParams(location.search).get('invite') || '').trim().toUpperCase() } catch { return '' }
}

export function captureInviteFromUrl() {
  const code = urlInviteCode();
  if (!CODE_RE.test(code)) return '';
  storeInvite(code);
  return code;
}

export function firstInviteCode() {
  const v = liveInvite();
  return v ? v.first : '';
}

export async function loadInvite() {
  if (!on) return null;
  const code = urlInviteCode();
  if (!CODE_RE.test(code)) return null;
  try {
    const shareId = await cloud.lookupInvite(code, deviceId());
    if (!shareId) return null;
    const plan = await cloud.getSharedPlan(shareId);
    if (!plan) return null;
    // Only a code that resolves is remembered, so a bad first link cannot block a later valid invite.
    storeInvite(code);
    lastPlan = plan;
    return plan;
  } catch { return null }
}

export function pendingPlan() { return lastPlan }

export async function refreshStatus() {
  if (!on || !cloud.signedIn()) {
    lastStatus = null; lastConfirmed = 0; applyRewards(0); return null;
  }
  try {
    const status = await cloud.referralStatus();
    lastStatus = status; lastConfirmed = status.confirmed; applyRewards(lastConfirmed);
    return status;
  } catch {
    lastStatus = null; lastConfirmed = 0; applyRewards(0, true); return null;
  }
}

export async function rotateCode() {
  if (!on || !cloud.signedIn()) return null;
  const status = await cloud.rotateReferral();
  lastStatus = status; lastConfirmed = status.confirmed; applyRewards(lastConfirmed);
  return status;
}

export function status() { return lastStatus }
export function confirmed() { return lastConfirmed }
export function hasLeaf() { return lastConfirmed >= 1 }
export function hasThemes() { return lastConfirmed >= 3 }
export function hasCardStyle() { return lastConfirmed >= 5 }

export function currentTheme() {
  const id = lsGet(THEME_KEY) || '';
  return THEME_IDS.has(id) ? id : '';
}

export function applyRewards(confirmedCount, keepSelection = false) {
  lastConfirmed = Math.max(0, Math.floor(+confirmedCount || 0));
  const theme = lastConfirmed >= 3 ? currentTheme() : '';
  if (theme && THEME_IDS.has(theme)) {
    if (typeof document !== 'undefined' && document.documentElement) document.documentElement.dataset.theme = theme;
  } else {
    if (typeof document !== 'undefined' && document.documentElement) delete document.documentElement.dataset.theme;
    if (lastConfirmed < 3 && !keepSelection) lsDel(THEME_KEY);
  }
}

export function setTheme(id) {
  if (!id || id === 'default') lsDel(THEME_KEY);
  else if (THEME_IDS.has(id)) lsSet(THEME_KEY, id);
  else return;
  applyRewards(lastConfirmed);
}

export function reset() {
  lastStatus = null; lastConfirmed = 0; lastPlan = null; applyRewards(0);
}

export function inviteLink(code) { return 'https://go-prepd.vercel.app/?invite=' + String(code || ''); }
