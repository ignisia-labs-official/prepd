import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://go-prepd.vercel.app';
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&middot;/g, '·');
const text = (s) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

const LANGS = [
  {
    code: 'en',
    rel: 'landing/index.html',
    canonical: `${BASE}/landing/`,
    free: /free/i,
    noPaywall: /no paywall/i,
    noPaidTier: /no paid tier/i,
  },
  {
    code: 'zh',
    rel: 'zh/landing/index.html',
    canonical: `${BASE}/zh/landing/`,
    free: /免费/,
    noPaywall: /付费墙/,
    noPaidTier: /付费档位/,
  },
  {
    code: 'hi',
    rel: 'hi/landing/index.html',
    canonical: `${BASE}/hi/landing/`,
    free: /मुफ़्त/,
    noPaywall: /पेवॉल/,
    noPaidTier: /पेड टियर/,
  },
  {
    code: 'es',
    rel: 'es/landing/index.html',
    canonical: `${BASE}/es/landing/`,
    free: /gratis/i,
    noPaywall: /muro de pago/i,
    noPaidTier: /plan de pago/i,
  },
  {
    code: 'ar',
    rel: 'ar/landing/index.html',
    canonical: `${BASE}/ar/landing/`,
    free: /مجان/,
    noPaywall: /جدار دفع/,
    noPaidTier: /فئة مدفوعة/,
  },
  {
    code: 'fr',
    rel: 'fr/landing/index.html',
    canonical: `${BASE}/fr/landing/`,
    free: /gratuit/i,
    noPaywall: /paywall/i,
    noPaidTier: /offre payante/i,
  },
];

function jsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(blocks.length >= 1, 'has JSON-LD');
  const nodes = [];
  for (const b of blocks) {
    const data = JSON.parse(b[1]);
    nodes.push(...(data['@graph'] || [data]));
  }
  return nodes;
}

function visibleFaq(html) {
  const section = html.match(/<section id="faq"[\s\S]*?<\/section>/);
  assert.ok(section, 'FAQ section is missing');
  return [...section[0].matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)].map(
    (m) => ({ q: text(m[1]), a: text(m[2]) })
  );
}

for (const lang of LANGS) {
  test(`landing AI readiness (${lang.code}): H1, meta, Open Graph, JSON-LD and Q&A`, () => {
    const html = read(lang.rel);

    // Head basics: title, description, canonical, robots, lang/dir.
    const title = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(title, 'has a title');
    const titleText = text(title[1]);
    assert.ok(titleText.length >= 20 && titleText.length <= 70, `title length is sensible (got ${titleText.length})`);
    assert.match(titleText, /^Prepd\b/, 'title starts with Prepd');
    assert.ok(html.includes('<html lang="'), 'has html lang');
    assert.ok(html.includes('dir="'), 'has html dir');
    assert.ok(html.includes('<meta name="robots" content="index, follow'), 'has robots meta');

    const desc = html.match(/<meta name="description" content="([^"]+)">/);
    assert.ok(desc, 'has a meta description');
    assert.ok(desc[1].length >= 60 && desc[1].length <= 200, `description length is sensible (got ${desc[1].length})`);
    assert.match(desc[1], lang.free, 'description states Prepd is free');
    assert.match(desc[1], lang.noPaywall, 'description says no paywall');
    assert.match(desc[1], lang.noPaidTier, 'description says no paid tier');

    // Open Graph and Twitter card.
    for (const prop of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type']) {
      assert.ok(new RegExp(`<meta property="${prop}" content="[^"]+">`).test(html), `has ${prop}`);
    }
    assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'), 'has twitter:card');
    assert.ok(html.includes(`<link rel="canonical" href="${lang.canonical}">`), 'self canonical');
    assert.ok(html.includes(`<meta property="og:url" content="${lang.canonical}">`), 'og:url matches canonical');
    assert.ok(html.includes('<meta property="og:image" content="https://go-prepd.vercel.app/landing/og-image.jpg">'), 'og:image is the live image');
    assert.ok(html.includes(`<meta property="og:title" content="${titleText}">`), 'og:title matches title');
    assert.ok(html.includes(`<meta property="og:description" content="${desc[1]}">`), 'og:description matches description');
    assert.ok(html.includes(`<meta name="twitter:title" content="${titleText}">`), 'twitter:title matches title');
    assert.ok(html.includes(`<meta name="twitter:description" content="${desc[1]}">`), 'twitter:description matches description');

    // Exactly one clear H1 with the name and what Prepd does.
    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
    assert.equal(h1s.length, 1, 'exactly one H1');
    const h1 = text(h1s[0][1]);
    assert.match(h1, /^Prepd\b/, 'H1 starts with Prepd');
    assert.ok(h1.length >= 20, 'H1 says what Prepd does');
    assert.ok((html.match(/class="dm-line"/g) || []).length >= 3, 'H1 keeps its line spans');

    // Free sentence appears in the visible page.
    const lede = html.match(/<p class="hero-lede">([\s\S]*?)<\/p>/);
    assert.ok(lede, 'has hero lede');
    const ledeText = text(lede[1]);
    assert.match(ledeText, lang.free, 'page says Prepd is free');
    assert.match(ledeText, lang.noPaywall, 'page says no paywall');
    assert.match(ledeText, lang.noPaidTier, 'page says no paid tier');
    const foot = html.match(/<p class="foot-free">([\s\S]*?)<\/p>/);
    assert.ok(foot, 'has free footer block');
    assert.match(text(foot[1]), lang.noPaywall, 'footer says no paywall');

    // FAQ: Q&A blocks with real H2 headings and matching FAQPage JSON-LD.
    const section = html.match(/<section id="faq"[\s\S]*?<\/section>/)[0];
    const h2Faq = section.match(/<summary><h2>[^<]+<\/h2><\/summary>/g) || [];
    assert.ok(h2Faq.length >= 10, `at least 10 Q&A blocks with real H2 headings (got ${h2Faq.length})`);
    const visible = visibleFaq(html);
    assert.equal(visible.length, h2Faq.length, 'every Q&A block is a details/summary/p pair');
    assert.ok(visible.length >= 10, 'FAQ has at least 10 questions');
    const nodes = jsonLd(html);
    const faq = nodes.find((n) => n['@type'] === 'FAQPage');
    assert.ok(faq, 'FAQPage JSON-LD exists');
    assert.equal(faq.url, lang.canonical, 'FAQPage url matches canonical');
    assert.equal(faq.mainEntity.length, visible.length, 'FAQPage count matches visible FAQ');
    visible.forEach((item, i) => {
      assert.equal(faq.mainEntity[i].name, item.q, `FAQ question ${i + 1} matches JSON-LD`);
      assert.equal(faq.mainEntity[i].acceptedAnswer.text, item.a, `FAQ answer ${i + 1} matches JSON-LD`);
    });

    // SoftwareApplication JSON-LD: free offer, Web, category, live URL, name.
    const sw = nodes.find((n) => [].concat(n['@type']).includes('SoftwareApplication'));
    assert.ok(sw, 'SoftwareApplication JSON-LD exists');
    assert.equal(sw.name, 'Prepd', 'JSON-LD name is Prepd');
    assert.equal(sw.url, `${BASE}/`, 'JSON-LD uses the live URL');
    assert.equal(sw.operatingSystem, 'Web', 'JSON-LD operatingSystem is Web');
    assert.ok(sw.applicationCategory, 'JSON-LD has applicationCategory');
    assert.equal(sw.isAccessibleForFree, true, 'JSON-LD isAccessibleForFree');
    assert.ok(sw.offers, 'JSON-LD has an offer');
    assert.equal(sw.offers['@type'], 'Offer');
    assert.equal(String(sw.offers.price), '0', 'free offer has price 0');
    assert.ok(sw.featureList && sw.featureList.length >= 3, 'JSON-LD lists features');

    // Required topics are present in the visible Q&A text.
    const allQa = visible.map((x) => `${x.q} ${x.a}`).join(' ').toLowerCase();
    if (lang.code === 'en') {
      for (const term of [
        'breakfast, lunch and dinner',
        'pantry count',
        'whole packs',
        'timers',
        'offline',
        '6 languages',
        'username and a password',
        'no email',
        'full kitchen',
        'simple planner',
        'no paywall',
        'no paid tier',
      ]) {
        assert.ok(allQa.includes(term), `English Q&A covers: ${term}`);
      }
      assert.ok(!allQa.includes('30+'), 'never says 30+');
      // Internal links to the feature pages.
      for (const slug of [
        'pantry-count',
        'meal-planner-that-works-offline',
        'grocery-list-in-whole-packs',
        'free-meal-planner-no-account',
        'meal-planner-that-counts-your-pantry',
      ]) {
        assert.ok(html.includes(`href="/landing/guides/${slug}/"`), `links to guide ${slug}`);
      }
      for (const slug of [
        'mealime-alternative',
        'yummly-alternative',
        'plan-to-eat-alternative',
        'paprika-alternative',
      ]) {
        assert.ok(html.includes(`href="/landing/alternatives/${slug}/"`), `links to ${slug}`);
      }
    }

    // Brand/claim rules and image alt text.
    assert.ok(!html.includes('30+'), 'never says 30+');
    assert.ok(!html.includes('Go Prepd'), 'never says Go Prepd');
    for (const img of html.match(/<img[^>]*>/g) || []) {
      assert.ok(/\salt=/.test(img), 'every image has alt text');
    }
  });
}

const ALT_SLUGS = ['mealime-alternative', 'paprika-alternative', 'plan-to-eat-alternative', 'yummly-alternative'];

for (const lang of ['', 'zh/', 'hi/', 'es/', 'ar/', 'fr/']) {
  for (const slug of ALT_SLUGS) {
    const rel = `${lang}landing/alternatives/${slug}.html`;
    test(`alternative page FAQ JSON-LD (${rel}) matches visible FAQ`, () => {
      const html = read(rel);
      const canonical = html.match(/<link rel="canonical" href="([^"]+)">/);
      assert.ok(canonical, 'has canonical');
      const visible = visibleFaq(html);
      assert.ok(visible.length >= 3, 'has visible FAQ');
      const faq = jsonLd(html).find((n) => n['@type'] === 'FAQPage');
      assert.ok(faq, 'FAQPage JSON-LD exists');
      assert.equal(faq.url, canonical[1], 'FAQPage url matches canonical');
      assert.equal(faq.mainEntity.length, visible.length, 'FAQPage count matches visible FAQ');
      visible.forEach((item, i) => {
        assert.equal(faq.mainEntity[i].name, item.q, `question ${i + 1} matches`);
        assert.equal(faq.mainEntity[i].acceptedAnswer.text, item.a, `answer ${i + 1} matches`);
      });
    });
  }
}
