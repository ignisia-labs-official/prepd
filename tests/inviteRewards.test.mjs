import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, REWARD_TIERS, MENU_STYLE_AT, hasLeaf, hasThemes, hasExtraThemes, hasCardStyle, hasGold, unlockedThemes, themeUnlocked, nextReward, countOf } from '../inviteRewards.js';

test('reward thresholds are easy to reach and consistent', () => {
  assert.equal(MENU_STYLE_AT, 3);
  assert.equal(hasLeaf(0), false); assert.equal(hasLeaf(1), true);
  assert.equal(hasThemes(0), false); assert.equal(hasThemes(1), true);
  assert.equal(hasExtraThemes(1), false); assert.equal(hasExtraThemes(2), true);
  assert.equal(hasCardStyle(2), false); assert.equal(hasCardStyle(3), true);
  assert.equal(hasGold(4), false); assert.equal(hasGold(5), true);
  assert.equal(countOf(-3), 0); assert.equal(countOf('4'), 4); assert.equal(countOf('x'), 0);
});

test('themes unlock in two packs', () => {
  assert.deepEqual(unlockedThemes(0), []);
  assert.deepEqual(unlockedThemes(1).map(t => t.id), ['peach', 'cream', 'ember']);
  assert.deepEqual(unlockedThemes(2).map(t => t.id), THEMES.map(t => t.id));
  assert.equal(themeUnlocked('peach', 1), true);
  assert.equal(themeUnlocked('ocean', 1), false);
  assert.equal(themeUnlocked('ocean', 2), true);
  assert.equal(themeUnlocked('nope', 9), false);
});

test('next reward names the closest locked tier', () => {
  assert.equal(nextReward(0).id, 'leaf');
  assert.equal(nextReward(0).left, 1);
  assert.equal(nextReward(1).id, 'extraThemes');
  assert.equal(nextReward(1).left, 1);
  assert.equal(nextReward(4).id, 'gold');
  assert.equal(nextReward(5), null);
  assert.equal(REWARD_TIERS.length, 5);
});
