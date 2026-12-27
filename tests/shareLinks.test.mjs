import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITE, referralLink, shareLink, reviewShareLine, familyInviteText } from '../shareLinks.js';
import { reviewT } from '../yearReviewText.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const LANGS = ['en', 'zh', 'hi', 'es', 'ar', 'fr'];

test('referral link is built from the username and hidden without one', () => {
  assert.equal(SITE, 'https://go-prepd.vercel.app/');
  assert.equal(referralLink('alice'), 'https://go-prepd.vercel.app/?ref=alice');
  assert.equal(referralLink('@alice'), 'https://go-prepd.vercel.app/?ref=alice');
  assert.equal(referralLink('a b'), 'https://go-prepd.vercel.app/?ref=a%20b');
  for (const bad of ['', '   ', '@', null, undefined]) {
    assert.equal(referralLink(bad), '', 'no referral link without a username');
    assert.equal(shareLink(bad), SITE, 'guest falls back to the site link');
  }
});

test('review share line carries the referral link for a signed-in user and the site link for a guest', () => {
  const tr = reviewT('en');
  assert.equal(reviewShareLine(tr, 'alice'), 'My year in Prepd, free at https://go-prepd.vercel.app/?ref=alice');
  const guest = reviewShareLine(tr, '');
  assert.equal(guest, 'My year in Prepd, free at https://go-prepd.vercel.app/');
  assert.ok(!guest.includes('?ref='), 'guest line has no referral parameter');
});

test('family invite text has the join link, the same referral line and the made-with line', () => {
  const tr = reviewT('en');
  const join = 'https://go-prepd.vercel.app/?joincode=ABCD2345';
  const text = familyInviteText(tr, join, 'alice');
  const lines = text.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'Join my family on Prepd, free at ' + join);
  assert.ok(lines[1].includes('My year in Prepd, free at https://go-prepd.vercel.app/?ref=alice'));
  assert.ok(lines[1].includes('made with Prepd, free'));
  assert.ok(lines[1].endsWith('made with Prepd, free'));
  assert.ok(!text.toLowerCase().includes('track') && !text.toLowerCase().includes('reward'));
  // No username (guest): no referral link, only the site link everywhere.
  const guest = familyInviteText(tr, join, '');
  assert.ok(!guest.includes('?ref='));
  assert.ok(guest.includes('https://go-prepd.vercel.app/'));
});

test('share copy exists in all six languages and keeps the link placeholder', () => {
  for (const l of LANGS) {
    const tr = reviewT(l);
    for (const key of ['My year in Prepd, free at {link}', 'Join my family on Prepd, free at {link}', 'made with Prepd, free', 'Copy', 'Link copied', 'Couldn’t copy the link. Try again.']) {
      const out = tr(key, { link: 'X' });
      assert.ok(out, `${l}: ${key} has copy`);
      if (l !== 'en') assert.notEqual(out, key, `${l}: ${key} translated`);
      assert.ok(!/\{\w+\}/.test(out), `${l}: ${key} has no leftover placeholder`);
      if (key.includes('{link}')) assert.ok(out.includes('X'), `${l}: ${key} keeps the link`);
    }
  }
  assert.equal(reviewT('es')('My year in Prepd, free at {link}', { link: 'L' }), 'Mi año en Prepd, gratis en L');
  assert.equal(reviewT('ar')('made with Prepd, free'), 'صُنع بواسطة Prepd، مجانًا');
  assert.equal(reviewT('fr')('Copy'), 'Copier');
});

test('review share, card caption, family invite and cache are wired without touching other screens', () => {
  const card = read('shareCard.js');
  assert.match(card, /reviewShareLine/);
  assert.match(card, /text: reviewShareLine\(tr, username\)/);
  assert.match(card, /canvas\.width = W; canvas\.height = H;/);
  const ui = read('yearReviewUi.js');
  assert.match(ui, /cloud\.signedIn\(\) \? cloud\.username\(\) : ''/);
  assert.match(ui, /shareYearCard\(data, tr, uname\)/);
  assert.match(ui, /id="yirCopy"/);
  assert.match(ui, /reviewShareLine\(tr, uname\)/);
  const app = read('app.js');
  assert.match(app, /familyInviteText\(reviewT\(curLang\(\)\), joinLink\(b\.dataset\.flink\), cloud\.signedIn\(\) \? cloud\.username\(\) : ''\)/);
  assert.match(app, /cloud\.familyJoinLink\(/);
  const sw = read('sw.js');
  assert.match(sw, /const V='sk-v80'/);
  assert.ok(sw.includes("'shareLinks.js'"), 'shareLinks.js cached');
  const links = read('shareLinks.js');
  assert.ok(!/\b(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/i.test(links), 'no SQL');
  assert.ok(!/fetch\(|localStorage|sessionStorage|indexedDB/.test(links), 'no storage or tracking in shareLinks.js');
});
