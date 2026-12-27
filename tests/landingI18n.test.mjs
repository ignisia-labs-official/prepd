import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://go-prepd.vercel.app';
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const LANGS = [
  { code: 'en', htmlLang: 'en', dir: 'ltr', prefix: '' },
  { code: 'zh', htmlLang: 'zh-Hans', dir: 'ltr', prefix: '/zh' },
  { code: 'hi', htmlLang: 'hi', dir: 'ltr', prefix: '/hi' },
  { code: 'es', htmlLang: 'es', dir: 'ltr', prefix: '/es' },
  { code: 'ar', htmlLang: 'ar', dir: 'rtl', prefix: '/ar' },
  { code: 'fr', htmlLang: 'fr', dir: 'ltr', prefix: '/fr' },
];
const PAGES = [
  { rel: 'landing/index.html', url: '/landing/' },
  { rel: 'landing/guides/pantry-count.html', url: '/landing/guides/pantry-count/' },
  { rel: 'landing/guides/meal-planner-that-works-offline.html', url: '/landing/guides/meal-planner-that-works-offline/' },
  { rel: 'landing/guides/grocery-list-in-whole-packs.html', url: '/landing/guides/grocery-list-in-whole-packs/' },
  { rel: 'landing/guides/free-meal-planner-no-account.html', url: '/landing/guides/free-meal-planner-no-account/' },
  { rel: 'landing/guides/meal-planner-that-counts-your-pantry.html', url: '/landing/guides/meal-planner-that-counts-your-pantry/' },
  { rel: 'landing/alternatives/mealime-alternative.html', url: '/landing/alternatives/mealime-alternative/' },
  { rel: 'landing/alternatives/yummly-alternative.html', url: '/landing/alternatives/yummly-alternative/' },
  { rel: 'landing/alternatives/plan-to-eat-alternative.html', url: '/landing/alternatives/plan-to-eat-alternative/' },
  { rel: 'landing/alternatives/paprika-alternative.html', url: '/landing/alternatives/paprika-alternative/' },
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

for (const page of PAGES) {
  test(page.rel + ': six language versions, hreflang, canonical, switcher and direction', () => {
    for (const l of LANGS) {
      const rel = l.code === 'en' ? page.rel : l.code + '/' + page.rel;
      const url = BASE + l.prefix + page.url;
      const html = read(rel);
      assert.ok(html.includes('<html lang="' + l.htmlLang + '" dir="' + l.dir + '">'), rel + ' html lang/dir');
      assert.ok(html.includes('<link rel="canonical" href="' + url + '">'), rel + ' self canonical');
      assert.ok(html.includes('<meta property="og:url" content="' + url + '">'), rel + ' og:url');
      for (const a of LANGS) {
        const href = BASE + a.prefix + page.url;
        assert.ok(html.includes('<link rel="alternate" hreflang="' + a.htmlLang + '" href="' + href + '">'), rel + ' alternate ' + a.htmlLang);
        assert.ok(html.includes('href="' + a.prefix + page.url + '" hreflang="' + a.htmlLang + '"'), rel + ' switcher link ' + a.htmlLang);
      }
      assert.ok(html.includes('hreflang="x-default" href="' + BASE + page.url + '"'), rel + ' x-default');
      assert.ok(html.includes('class="lang-switch"'), rel + ' switcher');
      assert.ok(html.includes('class="ls-globe"'), rel + ' globe icon');
      assert.ok(!/translate\.google|goog-te|translate-widget|tr\.kagi/i.test(html), rel + ' no translator widget');
      assert.ok(!/30\+/.test(html), rel + ' never says 30+');
      assert.ok(html.includes(BASE + '/landing/og-image.jpg'), rel + ' shared og image');
      assert.ok(!html.includes('/' + l.code + '/landing/og-image') && !html.includes('/' + l.code + '/landing/brand/'), rel + ' no localized asset urls');
      assert.ok(html.includes('data-lg="privacy"') && html.includes('data-lg="terms"') && html.includes('data-lg="cookies"'), rel + ' legal links');
      assert.ok(html.includes('/legalOverlay.js'), rel + ' legal overlay');
      if (l.code === 'ar') {
        assert.ok(html.includes('lang="ar" dir="rtl"'), rel + ' rtl');
        assert.ok(html.includes('\u0627\u0644\u0639\u0631\u0628\u064a\u0629'), rel + ' Arabic switcher label');
      }
      if (l.code !== 'en') {
        const footer = html.match(/<p class="foot-free"><strong>([\s\S]*?)<\/strong>/);
        assert.ok(footer, rel + ' free block');
        assert.notEqual(footer[1], 'Prepd is free to use forever.', rel + ' free line is translated');
        assert.ok(!html.includes('>Prepd is free to use forever.<'), rel + ' no English free line');
        assert.ok(!html.includes('>Privacy Policy<') && !html.includes('>Terms and Conditions<') && !html.includes('>Cookie Policy<'), rel + ' legal links translated');
      }
    }
  });
}

test('404 page carries all six translations, switcher and RTL Arabic', () => {
  const html = read('404.html');
  assert.ok(html.includes('class="ls"'), 'switcher');
  for (const l of LANGS) assert.ok(html.includes('data-lang="' + l.code + '"'), 'block ' + l.code);
  assert.ok(html.includes('<script src="/landing/assets/404.js" defer></script>'), '404-lang-script');
  assert.ok(html.includes('lang="ar" dir="rtl"'), 'rtl arabic block');
  assert.ok(html.includes('\u0633\u064a\u0627\u0633\u0629 \u0627\u0644\u062e\u0635\u0648\u0635\u064a\u0629'), 'arabic privacy link');
  for (const l of LANGS.filter((x) => x.code !== 'en')) {
    assert.ok(fs.existsSync(path.join(ROOT, l.code, '404.html')), l.code + ' localized 404');
  }
});

test('sitemap lists localized URLs and hreflang alternates', () => {
  const xml = read('sitemap.xml');
  assert.ok(xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
  for (const l of LANGS) {
    assert.ok(xml.includes('<loc>' + BASE + l.prefix + '/landing/</loc>'), 'landing ' + l.code);
    assert.ok(xml.includes('<loc>' + BASE + l.prefix + '/landing/guides/pantry-count/</loc>'), 'guide ' + l.code);
    assert.ok(xml.includes('<loc>' + BASE + l.prefix + '/landing/alternatives/mealime-alternative/</loc>'), 'alt ' + l.code);
  }
  assert.ok(xml.includes('hreflang="ar" href="' + BASE + '/ar/landing/guides/pantry-count/"'));
});

test('localized pages stay out of the app rewrite', () => {
  const cfg = JSON.parse(read('vercel.json'));
  const src = cfg.rewrites[0].source;
  const re = new RegExp('^' + src + '$');
  for (const l of LANGS.filter((x) => x.code !== 'en')) {
    assert.equal(re.test('/' + l.code + '/landing/'), false, 'rewrite excludes ' + l.code + ' landing');
    assert.equal(re.test('/' + l.code + '/landing/guides/pantry-count/'), false, 'rewrite excludes ' + l.code + ' guide');
  }
  assert.equal(re.test('/landing/'), false, 'rewrite excludes English landing');
  assert.equal(re.test('/some-app-route'), true, 'rewrite still sends app routes to /index');
});
