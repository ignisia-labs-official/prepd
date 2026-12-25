import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://go-prepd.vercel.app';

const PAGES = [
  {
    slug: 'pantry-count',
    h1: 'What is a pantry count?',
  },
  {
    slug: 'meal-planner-that-works-offline',
    h1: 'Is there a meal planner that works offline?',
  },
  {
    slug: 'grocery-list-in-whole-packs',
    h1: 'What is a grocery list in whole packs?',
  },
  {
    slug: 'free-meal-planner-no-account',
    h1: 'Is Prepd a free meal planner with no account needed?',
  },
];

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

function faqJsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const b of blocks) {
    const data = JSON.parse(b[1]);
    const graph = data['@graph'] || [data];
    const faq = graph.find((n) => n['@type'] === 'FAQPage');
    if (faq) return faq;
  }
  return null;
}

function visibleFaq(html) {
  const section = html.match(/<section id="faq"[\s\S]*?<\/section>/);
  assert.ok(section, 'FAQ section is missing');
  return [...section[0].matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)].map(
    (m) => ({ q: text(m[1]), a: text(m[2]) }),
  );
}

const titles = new Map();
const descs = new Map();

for (const page of PAGES) {
  const rel = `landing/guides/${page.slug}.html`;
  const url = `${BASE}/landing/guides/${page.slug}/`;

  test(`${page.slug}: page head, canonical, H1 and direct answer`, () => {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `${rel} exists`);
    const html = read(rel);

    const title = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(title, 'has a title');
    const desc = html.match(/<meta name="description" content="([^"]+)">/);
    assert.ok(desc, 'has a meta description');
    assert.ok(title[1].length >= 20 && title[1].length <= 70, 'title length is sensible');
    assert.ok(desc[1].length >= 70 && desc[1].length <= 165, 'description length is sensible');
    assert.ok(!titles.has(title[1]), `title is unique: ${title[1]}`);
    assert.ok(!descs.has(desc[1]), 'meta description is unique');
    titles.set(title[1], page.slug);
    descs.set(desc[1], page.slug);

    assert.match(html, new RegExp(`<link rel="canonical" href="${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">`));
    assert.match(html, new RegExp(`<meta property="og:url" content="${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">`));
    assert.match(html, new RegExp(`<meta property="og:title" content="${title[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">`));

    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
    assert.equal(h1s.length, 1, 'exactly one H1');
    const h1 = text(h1s[0][1]);
    assert.equal(h1, page.h1);
    assert.ok(h1.endsWith('?'), 'H1 is a question');

    const lede = html.match(/<p class="hero-lede">([\s\S]*?)<\/p>/);
    assert.ok(lede, 'has a hero lede');
    const words = text(lede[1]).split(/\s+/).filter(Boolean);
    assert.ok(words.length >= 40 && words.length <= 60, `direct answer is 40-60 words (got ${words.length})`);
    assert.match(text(lede[1]), /Prepd is free/i);

    assert.ok(html.includes('href="/landing/"'), 'links to /landing/');
    assert.ok(html.includes('href="https://go-prepd.vercel.app/'), 'links to the app');
  });

  test(`${page.slug}: 2-4 question H2 sections and matching FAQ JSON-LD`, () => {
    const html = read(rel);
    const sections = [...html.matchAll(/<section class="seo-sec[^"]*"[\s\S]*?<\/section>/g)];
    assert.ok(sections.length >= 2 && sections.length <= 4, `2-4 body sections (got ${sections.length})`);
    for (const s of sections) {
      const h2 = s[0].match(/<h2[^>]*>([\s\S]*?)<\/h2>/);
      assert.ok(h2, 'body section has an H2');
      assert.ok(text(h2[1]).endsWith('?'), `body H2 is a question: ${text(h2[1])}`);
    }

    const visible = visibleFaq(html);
    assert.ok(visible.length >= 3, 'FAQ has at least 3 questions');
    const jsonld = faqJsonLd(html);
    assert.ok(jsonld, 'FAQPage JSON-LD exists');
    assert.equal(jsonld.url, url);
    assert.equal(jsonld.mainEntity.length, visible.length, 'FAQ JSON-LD count matches visible FAQ');
    visible.forEach((item, i) => {
      assert.equal(jsonld.mainEntity[i].name, item.q, `FAQ question ${i + 1} matches JSON-LD`);
      assert.equal(jsonld.mainEntity[i].acceptedAnswer.text, item.a, `FAQ answer ${i + 1} matches JSON-LD`);
    });
  });

  test(`${page.slug}: footer, free block and claim rules`, () => {
    const html = read(rel);
    assert.ok(html.includes('<strong>Prepd is free to use forever.</strong>'), 'free block is present');
    assert.ok(html.includes('data-lg="privacy"'), 'privacy link is present');
    assert.ok(html.includes('data-lg="terms"'), 'terms link is present');
    assert.ok(html.includes('data-lg="cookies"'), 'cookies link is present');
    assert.ok(html.includes('/legalOverlay.js'), 'legal overlay script is present');
    for (const name of ['Mealime', 'Yummly', 'Paprika', 'Plan to Eat']) {
      assert.ok(!html.includes(name), `no competitor name: ${name}`);
    }
    assert.ok(!/\$\d/.test(html), 'no prices');
  });
}

test('sitemap lists the four new pages with trailing slashes', () => {
  const xml = read('sitemap.xml');
  for (const page of PAGES) {
    const loc = `<loc>${BASE}/landing/guides/${page.slug}/</loc>`;
    assert.ok(xml.includes(loc), `sitemap includes ${loc}`);
  }
  for (const keep of [
    `${BASE}/`,
    `${BASE}/landing/`,
    `${BASE}/landing/guides/meal-planner-that-counts-your-pantry/`,
    `${BASE}/landing/alternatives/mealime-alternative/`,
  ]) {
    assert.ok(xml.includes(`<loc>${keep}</loc>`), `sitemap keeps ${keep}`);
  }
});

test('landing page links to the four new pages', () => {
  const html = read('landing/index.html');
  for (const page of PAGES) {
    const href = `/landing/guides/${page.slug}/`;
    assert.ok(html.includes(`href="${href}"`), `landing page links to ${href}`);
  }
  assert.ok(html.includes('href="/landing/guides/meal-planner-that-counts-your-pantry/"'));
  assert.ok(html.includes('aria-label="Common questions"'), 'common questions row is present');
});
