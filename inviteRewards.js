// inviteRewards.js: pure reward tiers for confirmed invites.
// The tiers are easier to reach than before: 1 friend unlocks themes, 2 unlock more
// themes, 3 unlock the Menu card style, and 5 add a gold badge.
export const THEMES = [
  { id: 'peach', name: 'Peach', tier: 1 },
  { id: 'cream', name: 'Cream', tier: 1 },
  { id: 'ember', name: 'Ember', tier: 1 },
  { id: 'sunset', name: 'Sunset', tier: 2 },
  { id: 'ocean', name: 'Ocean', tier: 2 },
  { id: 'forest', name: 'Forest', tier: 2 }
];
export const THEME_IDS = new Set(THEMES.map(t => t.id));
export const REWARD_TIERS = [
  { at: 1, id: 'leaf', title: 'Leaf badge', desc: 'A leaf badge on your profile.' },
  { at: 1, id: 'themes', title: '3 colour themes', desc: 'Peach, Cream and Ember in Settings.' },
  { at: 2, id: 'extraThemes', title: '3 more colour themes', desc: 'Sunset, Ocean and Forest in Settings.' },
  { at: 3, id: 'card', title: 'Menu share card', desc: 'A Menu card style for your shared week plan.' },
  { at: 5, id: 'gold', title: 'Gold badge', desc: 'A gold ring and gold badge on your profile.' }
];
export const MENU_STYLE_AT = 3;

export const countOf = v => Math.max(0, Math.floor(Number(v) || 0));
export const hasLeaf = n => countOf(n) >= 1;
export const hasThemes = n => countOf(n) >= 1;
export const hasExtraThemes = n => countOf(n) >= 2;
export const hasCardStyle = n => countOf(n) >= MENU_STYLE_AT;
export const hasGold = n => countOf(n) >= 5;
export const unlockedThemes = n => THEMES.filter(t => countOf(n) >= t.tier);
export const themeUnlocked = (id, n) => THEME_IDS.has(id) && countOf(n) >= (THEMES.find(t => t.id === id)?.tier || 99);
export function nextReward(n) {
  const c = countOf(n);
  const next = REWARD_TIERS.find(t => c < t.at);
  return next ? { ...next, left: next.at - c } : null;
}
