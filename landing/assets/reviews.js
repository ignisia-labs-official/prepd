/* Landing app-reviews carousel for Prepd.
   Bootstrapped from app.js. Builds the translated reviews section with its styles, reads
   GET /cloud/reviews/public (same-origin proxy to the Prepd Worker) in pages, keeps only
   4 and 5 star reviews with a username and text, and shows the section only when at least 3
   reviews exist. The track loops without a jump, auto-moves unless the visitor asks for reduced
   motion, and can be dragged, swiped or moved with the arrow keys. */
(function () {
  'use strict';

  var sec = document.getElementById('reviews');
  if (sec) return;
  var anchor = document.getElementById('compare');
  if (!anchor || !anchor.parentNode) return;

  var API = '/cloud/reviews/public?limit=6';
  var MIN_REVIEWS = 3, MAX_PAGES = 12, SPEED = 34, GAP = 22;

  var TEXT = {
    en: { h2: 'What people say about Prepd', p: 'Real reviews from Prepd accounts, four stars and up.', stars: 'Rated {n} out of 5', region: 'App reviews' },
    zh: { h2: '大家这样评价 Prepd', p: '来自 Prepd 账户的真实评价，四星及以上。', stars: '评分 {n} 星，满分 5 星', region: '应用评价' },
    hi: { h2: 'Prepd के बारे में लोग क्या कहते हैं', p: 'Prepd खातों की असली समीक्षाएँ, चार स्टार और उससे ऊपर।', stars: 'रेटिंग: 5 में से {n} स्टार', region: 'ऐप समीक्षाएँ' },
    es: { h2: 'Lo que dice la gente sobre Prepd', p: 'Reseñas reales de cuentas de Prepd, de cuatro estrellas en adelante.', stars: 'Valoración: {n} de 5 estrellas', region: 'Reseñas de la app' },
    ar: { h2: 'ماذا يقول المستخدمون عن Prepd', p: 'تقييمات حقيقية من حسابات Prepd، بأربع نجوم أو أكثر.', stars: 'التقييم {n} من 5 نجوم', region: 'تقييمات التطبيق' },
    fr: { h2: 'Ce que les gens disent de Prepd', p: 'De vrais avis de comptes Prepd, quatre étoiles et plus.', stars: 'Note : {n} étoiles sur 5', region: 'Avis sur l’application' }
  };
  var lang = String(document.documentElement.lang || 'en').toLowerCase().split('-')[0];
  var T = TEXT[lang] || TEXT.en;

  var CSS = [
    '.reviews-sec{position:relative;padding:clamp(62px,7.5vw,104px) 0 clamp(40px,5vw,64px);background:var(--milk);overflow:hidden}',
    '.reviews-sec[hidden]{display:none}',
    '.reviews-sec .sec-head{margin-bottom:clamp(28px,3.6vw,44px)}',
    '.rev-viewport{position:relative;direction:ltr;overflow:hidden;padding:10px 0 26px;cursor:grab;touch-action:pan-y;-webkit-user-select:none;user-select:none;outline-offset:-3px;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 5%,#000 95%,transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 5%,#000 95%,transparent 100%)}',
    '.rev-viewport.is-dragging{cursor:grabbing}',
    '.rev-track{display:flex;align-items:stretch;gap:22px;width:max-content;will-change:transform}',
    '.rev-group{display:flex;align-items:stretch;gap:22px;flex:none}',
    '.rev-card{display:flex;flex-direction:column;gap:14px;flex:none;width:clamp(262px,76vw,360px);min-height:196px;padding:24px 26px 22px;border:2px solid var(--ink);border-radius:24px;background:var(--white);box-shadow:5px 5px 0 var(--ink);color:var(--ink);text-align:start}',
    '.rev-card:nth-child(3n+2){background:var(--blush);box-shadow:5px 5px 0 var(--coral)}',
    '.rev-card:nth-child(3n){background:#fff6e0;box-shadow:5px 5px 0 var(--butter)}',
    '.rev-stars{display:flex;gap:3px;color:var(--coral)}',
    '.rev-stars svg{width:20px;height:20px;fill:currentColor;flex:none}',
    '.rev-stars svg.rev-star-off{fill:none;stroke:var(--coral);stroke-width:1.8;stroke-linejoin:round}',
    '.rev-text{flex:1;margin:0;font:400 1.04rem/1.56 var(--body);color:var(--ink);overflow-wrap:anywhere;white-space:pre-line}',
    '.rev-by{display:flex;align-items:center;gap:10px;padding-top:12px;border-top:1.5px dashed var(--line-ink)}',
    '.rev-avatar{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;border:2px solid var(--ink);background:var(--butter);font:800 .95rem/1 var(--display);color:var(--ink);flex:none}',
    '.rev-name{font:700 .98rem/1.2 var(--display);letter-spacing:-.01em;color:var(--ink);overflow-wrap:anywhere}',
    'html[dir="rtl"] .rev-text{text-align:right}',
    '@media (max-width:600px){.rev-card{width:min(80vw,320px);padding:20px 20px 18px;border-radius:20px;box-shadow:4px 4px 0 var(--ink)}.rev-card:nth-child(3n+2){box-shadow:4px 4px 0 var(--coral)}.rev-card:nth-child(3n){box-shadow:4px 4px 0 var(--butter)}.rev-text{font-size:1rem}}'
  ].join('\n');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ---------- build the section (hidden until 3 or more reviews load) ---------- */
  function buildSection() {
    var style = document.createElement('style');
    style.id = 'reviews-css';
    style.textContent = CSS;
    document.head.appendChild(style);

    var s = el('section', 'reviews-sec');
    s.id = 'reviews';
    s.setAttribute('aria-labelledby', 'reviews-h');
    s.hidden = true;

    var wrap = el('div', 'wrap');
    var head = el('div', 'sec-head');
    var h2 = el('h2', null, T.h2);
    h2.id = 'reviews-h';
    head.appendChild(h2);
    head.appendChild(el('p', null, T.p));
    wrap.appendChild(head);
    s.appendChild(wrap);

    var view = el('div', 'rev-viewport');
    view.setAttribute('data-rev-view', '');
    view.setAttribute('tabindex', '0');
    view.setAttribute('role', 'group');
    view.setAttribute('aria-roledescription', 'carousel');
    view.setAttribute('aria-label', T.region);
    var track = el('div', 'rev-track');
    track.setAttribute('data-rev-track', '');
    view.appendChild(track);
    s.appendChild(view);

    anchor.parentNode.insertBefore(s, anchor);
    return { sec: s, view: view, track: track };
  }

  var built = buildSection();
  var view = built.view, track = built.track;

  var list = [];
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function clean(r) {
    if (!r || typeof r !== 'object') return null;
    var rating = Number(r.rating);
    var username = String(r.username == null ? '' : r.username).trim().slice(0, 40);
    var text = String(r.text == null ? '' : r.text).trim().slice(0, 500);
    if (!(rating >= 4 && rating <= 5) || !username || !text) return null;
    return { rating: Math.round(rating), username: username, text: text };
  }

  function getJSON(url) {
    return fetch(url, { headers: { Accept: 'application/json' } }).then(function (res) {
      if (!res.ok) throw new Error('reviews ' + res.status);
      return res.json();
    });
  }

  /* Load page by page until the Worker says there is no next page. */
  function loadAll() {
    var seen = {}, pages = 0;
    function page(url) {
      return getJSON(url).then(function (data) {
        var rows = data && Array.isArray(data.reviews) ? data.reviews : [];
        rows.forEach(function (row) {
          var r = clean(row);
          if (!r) return;
          var key = r.username + '\u0000' + r.rating + '\u0000' + r.text;
          if (seen[key]) return;
          seen[key] = true;
          list.push(r);
        });
        pages++;
        var next = data && typeof data.next === 'string' && data.next ? data.next : '';
        if (next && pages < MAX_PAGES) {
          return page(API + '&cursor=' + encodeURIComponent(next));
        }
        return list;
      });
    }
    return page(API);
  }

  var STAR = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6z';

  function stars(rating) {
    var box = el('span', 'rev-stars');
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', T.stars.replace('{n}', String(rating)));
    for (var i = 1; i <= 5; i++) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      if (i > rating) svg.setAttribute('class', 'rev-star-off');
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', STAR);
      svg.appendChild(p);
      box.appendChild(svg);
    }
    return box;
  }

  function card(r, hidden) {
    var c = el('article', 'rev-card');
    if (hidden) c.setAttribute('aria-hidden', 'true');
    c.appendChild(stars(r.rating));
    var q = el('blockquote', 'rev-text', r.text);
    q.setAttribute('dir', 'auto');
    c.appendChild(q);
    var by = el('footer', 'rev-by');
    var av = el('span', 'rev-avatar', r.username.charAt(0).toUpperCase());
    av.setAttribute('aria-hidden', 'true');
    by.appendChild(av);
    var name = el('span', 'rev-name', r.username);
    name.setAttribute('dir', 'auto');
    by.appendChild(name);
    c.appendChild(by);
    return c;
  }

  function build() {
    track.textContent = '';
    for (var copy = 0; copy < 2; copy++) {
      var group = el('div', 'rev-group');
      if (copy === 1) group.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < list.length; i++) group.appendChild(card(list[i], copy === 1));
      track.appendChild(group);
    }
  }

  /* ---------- endless motion + drag ---------- */
  var half = 0, x = 0, dragging = false, dragId = null, dragStart = 0, dragPos = 0, dragVel = 0, dragT = 0, dragVelX = 0, glide = 0;
  var raf = 0, lastT = 0, seen = false;

  function measure() {
    var g = track.firstElementChild;
    var w = g ? g.getBoundingClientRect().width + GAP : 0;
    if (!w || w === half) return;
    half = w;
    normalize();
    apply();
  }
  function normalize() {
    if (half <= 0) return;
    x = x % half;
    if (x > 0) x -= half;
  }
  function apply() {
    track.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
  }
  function wanted() {
    return !!(seen && !document.hidden && half > 0);
  }
  function kick() {
    if (!wanted() || raf) return;
    lastT = 0;
    raf = requestAnimationFrame(tick);
  }
  function stopAuto() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  function tick(now) {
    raf = 0;
    if (!wanted()) return;
    if (!lastT) lastT = now;
    var dt = Math.min(64, now - lastT) / 1000;
    lastT = now;
    if (!dragging) {
      var dx = -SPEED * dt;
      if (glide) {
        dx += glide * dt;
        glide *= Math.pow(0.12, dt);
        if (Math.abs(glide) < 12) glide = 0;
      }
      x += dx;
      normalize();
      apply();
    }
    raf = requestAnimationFrame(tick);
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    dragId = e.pointerId;
    dragStart = e.clientX;
    dragPos = x;
    dragVel = 0;
    dragT = 0;
    dragVelX = e.clientX;
    glide = 0;
    view.classList.add('is-dragging');
    try { view.setPointerCapture(e.pointerId); } catch (err) { }
    kick();
  }
  function onMove(e) {
    if (!dragging || e.pointerId !== dragId) return;
    var now = Date.now();
    x = dragPos + (e.clientX - dragStart);
    normalize();
    apply();
    if (dragT) {
      var ms = now - dragT;
      if (ms > 0) dragVel = dragVel * 0.6 + ((e.clientX - dragVelX) / ms) * 0.4;
    }
    dragVelX = e.clientX;
    dragT = now;
  }
  function onUp(e) {
    if (!dragging || e.pointerId !== dragId) return;
    dragging = false;
    dragId = null;
    view.classList.remove('is-dragging');
    try { view.releasePointerCapture(e.pointerId); } catch (err) { }
    if (Math.abs(dragVel) > 0.15) glide = Math.max(-1400, Math.min(1400, dragVel * 1000));
    kick();
  }
  function nudge(px) {
    x += px;
    normalize();
    apply();
  }

  view.addEventListener('pointerdown', onDown);
  view.addEventListener('pointermove', onMove);
  view.addEventListener('pointerup', onUp);
  view.addEventListener('pointercancel', onUp);
  view.addEventListener('dragstart', function (e) { e.preventDefault(); });
  view.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var g = track.firstElementChild;
    var c = g && g.firstElementChild ? g.firstElementChild.getBoundingClientRect().width + GAP : 300;
    e.preventDefault();
    nudge(e.key === 'ArrowRight' ? -c : c);
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      seen = entries[0].isIntersecting;
      if (seen) {
        measure();
        if (!reduceQuery.matches) kick();
      } else stopAuto();
    }, { threshold: 0.05 }).observe(view);
  } else {
    seen = true;
  }

  /* The auto motion follows the reduced-motion setting live; drag and keys always work. */
  function motionPref() {
    if (reduceQuery.matches) stopAuto();
    else kick();
  }
  if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', motionPref);
  else if (reduceQuery.addListener) reduceQuery.addListener(motionPref);

  window.addEventListener('resize', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure).catch(function () { });

  loadAll().then(function () {
    if (list.length < MIN_REVIEWS) return;
    build();
    built.sec.hidden = false;
    measure();
    if (!reduceQuery.matches) kick();
  }).catch(function () { built.sec.hidden = true; });
})();
