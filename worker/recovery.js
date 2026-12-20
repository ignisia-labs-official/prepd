// recovery.js: pure helpers for account recovery codes (used by the Worker and tests).
// Codes are 10 characters from a 32-character alphabet (50 bits of entropy each),
// shown as XXXXX-XXXXX. They are only stored as keyed hashes on the server.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LEN = 10;
export const RECOVERY_CODE_COUNT = 10;

function randomBytes(n) {
  const b = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b);
  else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
  return b;
}

export function newRecoveryCode(bytes = randomBytes(CODE_LEN)) {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[(bytes[i] ?? 0) & 31];
  return s.slice(0, 5) + '-' + s.slice(5);
}

export function newRecoveryCodes(count = RECOVERY_CODE_COUNT) {
  const n = Math.max(1, Math.min(30, Math.floor(Number(count) || 0) || RECOVERY_CODE_COUNT));
  const set = new Set();
  let guard = 0;
  while (set.size < n && guard++ < n * 50) set.add(newRecoveryCode());
  return [...set];
}

export function normalizeRecoveryCode(value) {
  const s = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== CODE_LEN) return '';
  const code = s.slice(0, 5) + '-' + s.slice(5);
  return /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/.test(code) ? code : '';
}

export function isValidRecoveryCode(value) {
  return normalizeRecoveryCode(value) !== '';
}
