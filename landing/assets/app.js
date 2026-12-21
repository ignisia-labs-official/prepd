(function () {
  'use strict';

  var root = document.documentElement;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reduceMotion() { return reduceQuery.matches; }
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* Only hide reveal content once this script is running, so a load failure cannot blank the page. */
  if ('IntersectionObserver' in window) root.classList.add('reveal-ready');

  /* Year in footer */
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- Dot Matrix Reveal (hero headline) ----------
     Decoration only: a small canvas samples the real h1 glyphs into a dot grid and
     resolves them into place. The h1 text stays in the HTML for search and screen
     readers; without JS, or with reduced motion, the finished state shows at once. */
  var dmWrap = $('[data-dm]');
  var dmH1 = dmWrap && $('.hero-h', dmWrap);
  var dmCanvas = dmWrap && $('.dm-canvas', dmWrap);
  var dmCtx = dmCanvas && dmCanvas.getContext ? dmCanvas.getContext('2d') : null;
  var dmLines = dmH1 ? $$('.dm-line', dmH1) : [];
  var dmStarted = false;
  var dmAnim = 0;
  var dmResize = 0;

  function dmDraw(animate) {
    if (!dmWrap || !dmCtx || !dmLines.length) return;
    if (dmAnim) { cancelAnimationFrame(dmAnim); dmAnim = 0; }

    var wrapRect = dmWrap.getBoundingClientRect();
    var w = Math.round(wrapRect.width);
    var h = Math.round(wrapRect.height);
    if (w < 2 || h < 2) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    dmCanvas.width = Math.round(w * dpr);
    dmCanvas.height = Math.round(h * dpr);

    var cs = getComputedStyle(dmLines[0]);
    var fontSize = parseFloat(cs.fontSize) || 48;
    var font = (cs.fontWeight || '800') + ' ' + fontSize + 'px ' + (cs.fontFamily || 'sans-serif');
    var letterSpacing = parseFloat(cs.letterSpacing);
    if (!isFinite(letterSpacing)) letterSpacing = 0;

    /* Draw the same words to an offscreen canvas at 2x, aligned to each line box. */
    var S = 2;
    var off = document.createElement('canvas');
    off.width = Math.ceil(w * S);
    off.height = Math.ceil(h * S);
    var octx = off.getContext('2d');
    if (!octx) return;
    octx.scale(S, S);
    octx.font = font;
    octx.textBaseline = 'alphabetic';
    octx.fillStyle = '#000';
    octx.strokeStyle = '#000';
    octx.lineWidth = fontSize * 0.022;
    octx.lineJoin = 'round';
    var nativeSpacing = 'letterSpacing' in octx;
    if (nativeSpacing) octx.letterSpacing = letterSpacing + 'px';

    dmLines.forEach(function (line) {
      var r = line.getBoundingClientRect();
      var text = line.textContent.replace(/\s+/g, ' ').trim();
      if (!text) return;
      var m = octx.measureText(text);
      var asc = m.fontBoundingBoxAscent != null ? m.fontBoundingBoxAscent : m.actualBoundingBoxAscent;
      var desc = m.fontBoundingBoxDescent != null ? m.fontBoundingBoxDescent : m.actualBoundingBoxDescent;
      if (!isFinite(asc)) asc = fontSize * 0.8;
      if (!isFinite(desc)) desc = fontSize * 0.24;
      var x = r.left - wrapRect.left;
      var y = (r.top - wrapRect.top) + (r.height - (asc + desc)) / 2 + asc;
      if (nativeSpacing) {
        octx.fillText(text, x, y);
        octx.strokeText(text, x, y);
      } else {
        var cx = x;
        for (var i = 0; i < text.length; i++) {
          octx.fillText(text[i], cx, y);
          octx.strokeText(text[i], cx, y);
          cx += octx.measureText(text[i]).width + letterSpacing;
        }
      }
    });

    var gap = Math.max(2.6, fontSize * 0.045);
    var radius = Math.max(0.95, gap * 0.38);
    var pixels;
    try { pixels = octx.getImageData(0, 0, off.width, off.height).data; } catch (err) { return; }

    var targets = [];
    for (var gy = gap * 0.5; gy < h; gy += gap) {
      for (var gx = gap * 0.5; gx < w; gx += gap) {
        var px = Math.round(gx * S);
        var py = Math.round(gy * S);
        if (px < 0 || py < 0 || px >= off.width || py >= off.height) continue;
        if (pixels[(py * off.width + px) * 4 + 3] > 84) targets.push({ x: gx, y: gy });
      }
    }
    if (!targets.length) return;

    var ink = '#211012';
    function paint(dots) {
      dmCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dmCtx.clearRect(0, 0, w, h);
      dmCtx.fillStyle = ink;
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        if (d.a <= 0.01) continue;
        dmCtx.globalAlpha = d.a;
        dmCtx.beginPath();
        dmCtx.arc(d.x, d.y, d.r, 0, 6.283185307);
        dmCtx.fill();
      }
      dmCtx.globalAlpha = 1;
    }

    var settled = targets.map(function (t) { return { x: t.x, y: t.y, r: radius, a: 1 }; });

    function showFinal() {
      paint(settled);
      dmWrap.classList.add('dm-on');
    }

    if (!animate || reduceMotion() || document.hidden) {
      showFinal();
      return;
    }

    /* Each dot starts on a nearby grid cell, then snaps into its glyph position. */
    var seeds = targets.map(function (t) {
      var ang = Math.random() * 6.283185307;
      var dist = gap * (1.1 + Math.random() * 2.4);
      return {
        tx: t.x, ty: t.y,
        sx: Math.max(radius, Math.min(w - radius, t.x + Math.cos(ang) * dist)),
        sy: Math.max(radius, Math.min(h - radius, t.y + Math.sin(ang) * dist)),
        delay: (t.x / w) * 170 + Math.random() * 130,
        dur: 520 + Math.random() * 200
      };
    });
    var dots = seeds.map(function () { return { x: 0, y: 0, r: 0, a: 0 }; });
    var total = 170 + 130 + 720;
    var t0 = 0;

    function frame(now) {
      if (!t0) t0 = now;
      var elapsed = now - t0;
      for (var i = 0; i < seeds.length; i++) {
        var p = (elapsed - seeds[i].delay) / seeds[i].dur;
        if (p < 0) p = 0; else if (p > 1) p = 1;
        var e = 1 - Math.pow(1 - p, 3);
        dots[i].x = seeds[i].sx + (seeds[i].tx - seeds[i].sx) * e;
        dots[i].y = seeds[i].sy + (seeds[i].ty - seeds[i].sy) * e;
        dots[i].r = radius * (0.45 + 0.55 * e);
        dots[i].a = Math.min(1, p * 3.2);
      }
      paint(dots);
      dmWrap.classList.add('dm-on');
      if (elapsed < total) {
        dmAnim = requestAnimationFrame(frame);
      } else {
        dmAnim = 0;
        paint(settled);
      }
    }
    dmAnim = requestAnimationFrame(frame);
  }

  function dmStart() {
    if (dmStarted) return;
    dmStarted = true;
    dmDraw(true);
  }

  if (dmWrap && dmCtx && dmLines.length) {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (dmStarted) dmDraw(false); else dmStart();
      });
      window.setTimeout(dmStart, 800);
    } else {
      dmStart();
    }
    window.addEventListener('resize', function () {
      if (!dmStarted) return;
      clearTimeout(dmResize);
      dmResize = window.setTimeout(function () { dmDraw(false); }, 160);
    }, { passive: true });
    if (reduceQuery.addEventListener) {
      reduceQuery.addEventListener('change', function () { if (dmStarted) dmDraw(false); });
    }
  }

  /* ---------- Header state, scroll progress bar, light hero parallax ---------- */
  var header = $('.site-head');
  var progress = $('.scroll-progress');
  var hero = $('.hero');
  var plx = $$('.hero .plx');
  var deskQuery = window.matchMedia('(min-width: 901px)');
  var docH = 1;
  function measureDoc() { docH = Math.max(1, root.scrollHeight - window.innerHeight); }
  measureDoc();

  var scrollQueued = false;
  function onFrame() {
    scrollQueued = false;
    var y = window.scrollY || window.pageYOffset || 0;
    if (header) header.classList.toggle('is-stuck', y > 8);
    if (progress) progress.style.transform = 'scaleX(' + Math.min(1, y / docH).toFixed(4) + ')';
    if (!plx.length) return;
    if (!reduceMotion() && deskQuery.matches && hero) {
      var hr = hero.getBoundingClientRect();
      if (hr.bottom > -120 && hr.top < window.innerHeight) {
        plx.forEach(function (el) {
          var d = parseFloat(el.getAttribute('data-depth') || '0');
          var shift = y * d * 0.05;
          if (shift > 24) shift = 24;
          if (shift < -24) shift = -24;
          el.style.transform = 'translate3d(0,' + shift.toFixed(2) + 'px,0)';
        });
        return;
      }
    }
    plx.forEach(function (el) { el.style.transform = ''; });
  }
  function requestFrame() {
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(onFrame); }
  }
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', function () { measureDoc(); requestFrame(); }, { passive: true });
  window.addEventListener('load', function () { measureDoc(); requestFrame(); });
  document.addEventListener('toggle', function (e) {
    if (e.target && e.target.tagName === 'DETAILS') { measureDoc(); requestFrame(); }
  }, true);
  requestFrame();

  /* ---------- Scroll reveals ---------- */
  var revealEls = $$('.reveal');
  if (revealEls.length) {
    if (!('IntersectionObserver' in window) || reduceMotion()) {
      revealEls.forEach(function (el) { el.classList.add('is-in'); });
    } else {
      var revealIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            revealIO.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
      revealEls.forEach(function (el) { revealIO.observe(el); });
    }
  }

  /* ---------- How it works story ----------
     Wide screens: a sticky stage switches panels as the steps scroll.
     Small screens: each panel is copied above its own step, so text never slides under a sticky visual. */
  var story = $('.story');
  if (story) {
    var stage = $('.story-stage', story);
    var panels = $$('.story-panel', story);
    var steps = $$('.story-step', story);
    var fill = $('.story-fill', story);
    var activeStep = -1;
    var storyVisible = true;
    var storyQueued = false;
    var storySmall = window.matchMedia('(max-width: 900px)');

    function setStep(i) {
      if (i === activeStep) return;
      activeStep = i;
      if (stage) stage.setAttribute('data-active', String(i));
      panels.forEach(function (p, n) { p.classList.toggle('is-active', n === i); });
      steps.forEach(function (s, n) { s.classList.toggle('is-active', n === i); });
      if (fill) fill.style.transform = 'scaleY(' + (steps.length > 1 ? (i / (steps.length - 1)) : 1) + ')';
    }
    function computeStory() {
      storyQueued = false;
      if (!storyVisible || !steps.length) return;
      var line = window.innerHeight * (storySmall.matches ? 0.62 : 0.52);
      var idx = 0;
      for (var n = 0; n < steps.length; n++) {
        var r = steps[n].getBoundingClientRect();
        if (r.top <= line) idx = n;
      }
      setStep(idx);
    }
    function queueStory() {
      if (!storyQueued) { storyQueued = true; requestAnimationFrame(computeStory); }
    }
    setStep(0);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        storyVisible = entries[0].isIntersecting;
        if (storyVisible) queueStory();
      }, { rootMargin: '15% 0px 15% 0px' }).observe(story);
    }
    window.addEventListener('scroll', queueStory, { passive: true });
    window.addEventListener('resize', queueStory, { passive: true });

    var visualHosts = [];
    steps.forEach(function (step, i) {
      if (!panels[i]) return;
      var host = document.createElement('div');
      host.className = 'step-visual';
      host.setAttribute('aria-hidden', 'true');
      var clone = panels[i].cloneNode(true);
      clone.classList.add('is-active');
      host.appendChild(clone);
      step.insertBefore(host, step.firstChild);
      visualHosts.push(host);
    });
    if (visualHosts.length) {
      if (!('IntersectionObserver' in window) || reduceMotion()) {
        visualHosts.forEach(function (h) { h.classList.add('is-in'); });
      } else {
        var visualIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              visualIO.unobserve(entry.target);
            }
          });
        }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
        visualHosts.forEach(function (h) { visualIO.observe(h); });
      }
    }
    computeStory();
  }

  /* ---------- Full kitchen / Simple planner tabs ---------- */
  var tabs = $$('.mode[role=\"tab\"]');
  function showMode(tab, moveFocus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var pick = t.querySelector('.pick');
      if (pick) pick.textContent = on ? 'Showing this preview' : 'Show this preview';
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    if (moveFocus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { showMode(t, false); });
    t.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); showMode(next, true); }
    });
  });
  if (tabs.length) showMode(tabs[0], false);

  /* ---------- Mobile menu: close on link pick, Escape, or outside click ---------- */
  var menu = document.querySelector('details.menu');
  if (menu) {
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) menu.open = false; });
    document.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.open) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
  }

  /* ---------- Ticker pause / play ---------- */
  var ticker = $('.ticker');
  var tickerBtn = $('.ticker-btn');
  if (ticker && tickerBtn) {
    tickerBtn.addEventListener('click', function () {
      var paused = tickerBtn.getAttribute('aria-pressed') === 'true';
      tickerBtn.setAttribute('aria-pressed', paused ? 'false' : 'true');
      ticker.classList.toggle('is-paused', !paused);
    });
  }

  /* ---------- Cooking timer: counts down only while the card is on screen ---------- */
  var timeEl = document.getElementById('timer-time');
  var ringEl = $('.timer-ring .rf');
  var cookWrap = $('.cook-card-wrap');
  if (timeEl && ringEl && cookWrap) {
    var TOTAL = 1200;
    var remaining = TOTAL;
    var C = 2 * Math.PI * 27;
    var intervalId = null;
    var lastTick = 0;
    var running = false;
    var lastSec = -1;
    ringEl.style.strokeDasharray = C.toFixed(2);

    var fmt = function (sec) {
      sec = Math.max(0, Math.ceil(sec));
      var m = Math.floor(sec / 60);
      var s = sec % 60;
      return m + ':' + (s < 10 ? '0' : '') + s;
    };
    var paintTimer = function () {
      var sec = Math.max(0, Math.ceil(remaining));
      if (sec !== lastSec) { timeEl.textContent = fmt(sec); lastSec = sec; }
      ringEl.style.strokeDashoffset = (C * (1 - remaining / TOTAL)).toFixed(2);
    };
    var stopTimer = function () {
      if (intervalId) { clearInterval(intervalId); intervalId = null; }
    };
    var tickTimer = function () {
      var now = performance.now();
      remaining -= (now - lastTick) / 1000;
      lastTick = now;
      if (remaining <= 0) { remaining = 0; running = false; stopTimer(); }
      paintTimer();
    };
    var startTimer = function () {
      if (running || reduceMotion() || remaining <= 0) return;
      running = true;
      lastTick = performance.now();
      intervalId = setInterval(tickTimer, 250);
      paintTimer();
    };
    var pauseTimer = function () {
      if (!running) return;
      tickTimer();
      running = false;
      stopTimer();
    };
    paintTimer();
    if (!reduceMotion() && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) startTimer(); else pauseTimer();
        });
      }, { threshold: 0.35 }).observe(cookWrap);
    }
  }

  /* ---------- Active nav link follows the section in the middle band ---------- */
  var navLinks = $$('.nav-main a[href^=\"#\"]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    var navMap = {};
    navLinks.forEach(function (a) { navMap[a.getAttribute('href').slice(1)] = a; });
    var sections = Object.keys(navMap).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (sections.length) {
      var inBand = {};
      var syncNav = function () {
        var activeId = null;
        sections.forEach(function (sec) { if (inBand[sec.id]) activeId = sec.id; });
        navLinks.forEach(function (a) {
          if (activeId && a.getAttribute('href') === '#' + activeId) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      };
      var navIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) inBand[entry.target.id] = true;
          else delete inBand[entry.target.id];
        });
        syncNav();
      }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
      sections.forEach(function (sec) { navIO.observe(sec); });
    }
  }
})();
