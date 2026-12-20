import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecoveryCode, newRecoveryCodes, normalizeRecoveryCode, isValidRecoveryCode, RECOVERY_CODE_COUNT } from '../worker/recovery.js';

test('codes use the safe alphabet and the XXXXX-XXXXX format', () => {
  for (let i = 0; i < 200; i++) {
    const c = newRecoveryCode();
    assert.match(c, /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
    assert.equal(normalizeRecoveryCode(c), c);
    assert.equal(isValidRecoveryCode(c), true);
  }
});

test('a code set has the requested size and no duplicates', () => {
  const codes = newRecoveryCodes();
  assert.equal(codes.length, RECOVERY_CODE_COUNT);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(newRecoveryCodes(3).length, 3);
});

test('input is normalised and bad codes are rejected', () => {
  assert.equal(normalizeRecoveryCode(' abcde-fghjk '), 'ABCDE-FGHJK');
  assert.equal(normalizeRecoveryCode('ABCDE FGHJK'), 'ABCDE-FGHJK');
  assert.equal(normalizeRecoveryCode('ABCDEFGHJK'), 'ABCDE-FGHJK');
  assert.equal(normalizeRecoveryCode('ABCDE-FGHJ'), '');
  assert.equal(isValidRecoveryCode('00000-00000'), false);
  assert.equal(isValidRecoveryCode('IIIII-OOOOO'), false);
  assert.equal(isValidRecoveryCode(null), false);
  assert.equal(isValidRecoveryCode('ABCDE-FGHJK-EXTRA'), false);
});

test('random source bytes map to the full alphabet with no throw on short input', () => {
  assert.equal(newRecoveryCode(new Uint8Array(1)).length, 11);
  assert.equal(newRecoveryCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])), '23456-789AB');
});
