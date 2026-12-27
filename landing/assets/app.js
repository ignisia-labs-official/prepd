(function () {
  'use strict';

  var root = document.documentElement;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wideQuery = window.matchMedia('(min-width: 901px)');
  var trackQuery = window.matchMedia('(min-width: 1024px) and (pointer: fine)');
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(p) { return 1 - Math.pow(1 - p, 3); }
  function easeInOut(p) { return p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function reduceMotion() { return reduceQuery.matches; }

  /* Only hide reveal content once this script is running, so a load failure cannot blank the page. */
  if ('IntersectionObserver' in window) root.classList.add('reveal-ready');
  var motionOn = !reduceQuery.matches && 'IntersectionObserver' in window;
  root.classList.toggle('motion', motionOn);
  var ticking = false, vw = window.innerWidth, vh = window.innerHeight, docH = 1;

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
    if (root.getAttribute('dir') === 'rtl') return;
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
        measure();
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

  /* ---------- Shared references ---------- */
  var header = $('.site-head');
  var progress = $('.scroll-progress');
  var hero = $('.hero');
  var heroStage = $('.hero-stage');
  var plx = $$('.hero .plx').map(function (el) { return { el: el, d: parseFloat(el.getAttribute('data-depth') || '0') }; });

  /* ---------- How it works story ---------- */
  var story = $('.story');
  var storyStage = $('.story-stage');
  var panels = storyStage ? $$('.story-panel', storyStage) : [];
  var steps = story ? $$('.story-step', story) : [];
  var fill = story ? $('.story-fill', story) : null;
  var fxCanvas = story ? $('.story-fx', story) : null;
  var fxCtx = fxCanvas && fxCanvas.getContext ? fxCanvas.getContext('2d') : null;
  var fxOn = false;
  var panelData = panels.map(function (p, n) {
    var anims = $$('.anim', p).map(function (el, i) {
      var v = parseFloat(el.style.getPropertyValue('--i'));
      return { el: el, i: isFinite(v) ? v : i + 1 };
    });
    var rows = $$('.g-row', p);
    return {
      anims: anims,
      chk: rows.length > 3 ? [rows[2], rows[3]] : [],
      ring: n === 2 ? $('.mock-ring .mf', p) : null
    };
  });
  var B1 = 0.36, B2 = 0.69, BW = 0.045;
  var MOCK_RING_C = 2 * Math.PI * 15;
  var lastA = [NaN, NaN, NaN];
  var lastQ = [-1, -1, -1];
  var storyStep = -1;
  var storySmall = window.matchMedia('(max-width: 900px)');

  function setStep(i) {
    if (i === storyStep) return;
    storyStep = i;
    if (storyStage) storyStage.setAttribute('data-active', String(i));
    panels.forEach(function (p, n) { p.classList.toggle('is-active', n === i); });
    steps.forEach(function (s, n) { s.classList.toggle('is-active', n === i); });
    if (fill && !(motionOn && wideQuery.matches)) fill.style.transform = 'scaleY(' + (steps.length > 1 ? (i / (steps.length - 1)) : 1) + ')';
  }

  function computeStory() {
    if (!steps.length) return;
    var line = vh * (storySmall.matches ? 0.62 : 0.52);
    var idx = 0;
    for (var n = 0; n < steps.length; n++) {
      if (steps[n].getBoundingClientRect().top <= line) idx = n;
    }
    setStep(idx);
  }

  function fxClear() {
    if (!fxOn || !fxCtx || !fxCanvas) { fxOn = false; return; }
    fxCtx.setTransform(1, 0, 0, 1, 0, 0);
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    fxOn = false;
  }

  function drawFx(p) {
    if (!fxCtx || !fxCanvas) return;
    var bp = 0, k = 0;
    for (k = 0; k < 2; k++) {
      var bd = k === 0 ? B1 : B2;
      var t0 = (p - (bd - BW)) / (2 * BW);
      if (t0 > 0 && t0 < 1) { bp = t0; break; }
    }
    if (!bp) { fxClear(); return; }
    var W = fxCanvas.clientWidth, H = fxCanvas.clientHeight;
    if (W < 2 || H < 2) return;
    var s = 1.5;
    var cw = Math.round(W * s), ch = Math.round(H * s);
    if (fxCanvas.width !== cw || fxCanvas.height !== ch) { fxCanvas.width = cw; fxCanvas.height = ch; }
    fxCtx.setTransform(s, 0, 0, s, 0, 0);
    fxCtx.clearRect(0, 0, W, H);
    fxOn = true;
    var env = Math.sin(Math.PI * bp);
    for (var i = 0; i < 14; i++) {
      var r1 = ((i * 47) % 100) / 100, r2 = ((i * 71 + 13) % 100) / 100, r3 = ((i * 29 + 41) % 100) / 100;
      var t = easeInOut(clamp(bp * 1.15 - r3 * 0.18, 0, 1));
      var sx = W * (0.36 + r1 * 0.34), sy = H * (0.28 + r2 * 0.46);
      var ex = W * (0.2 + r2 * 0.32), ey = H * (0.25 + r1 * 0.5);
      var mx = (sx + ex) / 2, my = Math.min(sy, ey) - H * (0.12 + r3 * 0.16);
      var u = 1 - t;
      var x = u * u * sx + 2 * u * t * mx + t * t * ex;
      var y = u * u * sy + 2 * u * t * my + t * t * ey;
      fxCtx.globalAlpha = env * (0.55 + r2 * 0.4);
      fxCtx.fillStyle = i % 3 === 0 ? '#ff4d3d' : i % 3 === 1 ? '#211012' : '#ffd466';
      fxCtx.beginPath();
      fxCtx.arc(x, y, 2.4 + r3 * 2.2, 0, 6.283185);
      fxCtx.fill();
    }
    fxCtx.globalAlpha = 1;
  }

  function scrubAct(i, q) {
    var d = panelData[i];
    if (!d) return;
    var keep = i === 2 ? 1 : 2;
    for (var k = 0; k < d.anims.length; k++) {
      var a = d.anims[k];
      if (a.i <= keep) {
        a.el.style.opacity = '1';
        a.el.style.transform = 'none';
        continue;
      }
      var e = easeOut(clamp((q - (a.i - 3) * 0.1 - 0.02) / 0.22, 0, 1));
      a.el.style.opacity = e.toFixed(3);
      a.el.style.transform = e >= 1 ? 'none' : 'translate3d(0,' + ((1 - e) * 20).toFixed(1) + 'px,0) scale(' + (0.965 + 0.035 * e).toFixed(3) + ')';
    }
    if (i === 1) {
      if (d.chk[0]) d.chk[0].classList.toggle('is-checked', q > 0.5);
      if (d.chk[1]) d.chk[1].classList.toggle('is-checked', q > 0.68);
    }
    if (i === 2 && d.ring) {
      var rq = easeOut(clamp((q - 0.3) / 0.65, 0, 1));
      d.ring.style.strokeDashoffset = (MOCK_RING_C - (MOCK_RING_C - 23.56) * rq).toFixed(2);
    }
  }

  function setStory(p) {
    var idx = p < B1 ? 0 : p < B2 ? 1 : 2;
    setStep(idx);
    var bounds = [B1, B2];
    for (var i = 0; i < panels.length && i < 3; i++) {
      var enter = i === 0 ? 1 : clamp((p - (bounds[i - 1] - BW)) / (2 * BW), 0, 1);
      var exit = i === 2 ? 1 : 1 - clamp((p - (bounds[i] - BW)) / (2 * BW), 0, 1);
      var a = Math.min(enter, exit);
      if (lastA[i] !== lastA[i] || Math.abs(a - lastA[i]) > 0.0008) {
        lastA[i] = a;
        var panel = panels[i];
        var x = ((1 - enter) - (1 - exit)) * 24;
        var ry = ((1 - exit) - (1 - enter)) * 34;
        panel.style.opacity = a.toFixed(3);
        panel.style.visibility = a < 0.002 ? 'hidden' : 'visible';
        panel.style.transform = 'translate3d(' + x.toFixed(2) + '%,0,0) rotateY(' + ry.toFixed(2) + 'deg) scale(' + (0.9 + 0.1 * a).toFixed(3) + ')';
      }
      if (a > 0.001) {
        var start = i === 0 ? 0 : bounds[i - 1] + BW;
        var end = i === 2 ? 1 : bounds[i] - BW;
        var q = clamp((p - start) / (end - start), 0, 1);
        if (lastQ[i] !== q) { lastQ[i] = q; scrubAct(i, q); }
      } else if (lastQ[i] !== -1) {
        lastQ[i] = -1;
      }
    }
    if (fill) fill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
    drawFx(p);
  }

  function resetStory() {
    panels.forEach(function (p, i) {
      p.style.transform = '';
      p.style.opacity = '';
      p.style.visibility = '';
      lastA[i] = NaN;
      lastQ[i] = -1;
    });
    panelData.forEach(function (d) {
      d.anims.forEach(function (a) { a.el.style.opacity = ''; a.el.style.transform = ''; });
      if (d.ring) d.ring.style.strokeDashoffset = '';
      d.chk.forEach(function (r) { if (r) r.classList.remove('is-checked'); });
    });
    if (fill) fill.style.transform = '';
    if (storyStage) storyStage.style.opacity = '';
    fxClear();
    storyStep = -1;
  }

  /* Mobile/tablet cards: copy each story panel above its own step. */
  var visualHosts = [];
  if (story) {
    steps.forEach(function (step, i) {
      if (!panels[i]) return;
      var host = document.createElement('div');
      host.className = 'step-visual';
      host.setAttribute('aria-hidden', 'true');
      var clone = panels[i].cloneNode(true);
      clone.classList.add('is-active');
      clone.removeAttribute('style');
      $$('.anim', clone).forEach(function (el) { el.style.opacity = ''; el.style.transform = ''; });
      $$('.g-row', clone).forEach(function (r) { r.classList.remove('is-checked'); });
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
  }

  /* ---------- Features track ---------- */
  var featPin = $('.feat-pin');
  var bento = $('.bento');
  var featBar = $('.feat-progress i');
  var cells = bento ? $$('.b-cell', bento) : [];
  var featActive = false;
  var featOffs = [], featWids = [], featMaxX = 1;

  function stepFeat() {
    if (!featActive || !featPin || !bento) return;
    var rect = featPin.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > vh) return;
    var range = rect.height - vh;
    if (range <= 0) return;
    var p = clamp(-rect.top / range, 0, 1);
    var x = -p * featMaxX;
    bento.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
    if (featBar) featBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    var half = vw / 2;
    for (var i = 0; i < cells.length; i++) {
      var rel = clamp((x + featOffs[i] + featWids[i] / 2 - half) / vw * 1.35, -1, 1);
      var ar = Math.abs(rel);
      cells[i].style.transform = 'perspective(1400px) rotateY(' + (-rel * 9).toFixed(2) + 'deg) translateZ(' + (-ar * 80).toFixed(1) + 'px) scale(' + (1 - ar * 0.05).toFixed(3) + ')';
      cells[i].style.opacity = (1 - ar * 0.35).toFixed(3);
    }
  }

  if (bento) {
    bento.addEventListener('focusin', function (e) {
      if (!featActive || !featPin) return;
      var cell = e.target.closest ? e.target.closest('.b-cell') : null;
      if (!cell) return;
      var idx = cells.indexOf(cell);
      if (idx < 0) return;
      var rect = featPin.getBoundingClientRect();
      var range = rect.height - vh;
      if (range <= 0) return;
      var target = clamp((featOffs[idx] + featWids[idx] / 2 - vw / 2) / featMaxX, 0, 1);
      var cur = clamp(-rect.top / range, 0, 1);
      if (Math.abs(cur - target) > 0.02) {
        window.scrollTo({ top: window.scrollY + rect.top + target * range, behavior: 'smooth' });
      }
    });
  }

  /* ---------- Two modes: flood + preview flip ---------- */
  var modesSec = $('.modes-sec');
  var floodEl = modesSec ? $('.flood', modesSec) : null;

  function flood(tab) {
    if (!motionOn || !floodEl || !modesSec || !floodEl.animate) return;
    var sr = modesSec.getBoundingClientRect();
    var tr = tab.getBoundingClientRect();
    var fx = tr.left + tr.width / 2 - sr.left;
    var fy = tr.top + tr.height / 2 - sr.top;
    var scale = 2 * Math.hypot(sr.width, sr.height) / 700;
    floodEl.style.left = fx.toFixed(0) + 'px';
    floodEl.style.top = fy.toFixed(0) + 'px';
    floodEl.style.background = tab.id === 'tab-full' ? 'var(--coral)' : 'var(--butter)';
    floodEl.animate([
      { transform: 'scale(0)', opacity: 0.85 },
      { transform: 'scale(' + scale.toFixed(2) + ')', opacity: 0 }
    ], { duration: 720, easing: 'cubic-bezier(.23,1,.32,1)' });
  }

  var tabs = $$('.mode[role="tab"]');
  function showMode(tab, moveFocus, fromUser) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var pick = t.querySelector('.pick');
      var showTxt = (modesSec && modesSec.getAttribute('data-show-preview')) || 'Show this preview';
      var showingTxt = (modesSec && modesSec.getAttribute('data-showing-preview')) || 'Showing this preview';
      if (pick) pick.textContent = on ? showingTxt : showTxt;
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    if (fromUser) flood(tab);
    if (moveFocus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { showMode(t, false, true); });
    t.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); showMode(next, true, true); }
    });
  });
  if (tabs.length) showMode(tabs[0], false, false);

  /* ---------- Cooking band: big ring follows scroll ---------- */
  var cookBand = $('.cook-band');
  var ringFg = cookBand ? $('.cook-bigring .cfg', cookBand) : null;
  var RING_C = 2 * Math.PI * 180;

  function stepCook() {
    if (!ringFg || !cookBand) return;
    var rect = cookBand.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > vh + 200) return;
    var p = clamp((vh - rect.top) / (vh * 0.5 + rect.height * 0.5), 0, 1);
    ringFg.style.strokeDashoffset = (RING_C * (1 - easeOut(p))).toFixed(1);
  }

  /* ---------- Marquee ribbon: reacts to scroll when motion is on ---------- */
  var ticker = $('.ticker');
  var tickerTrack = $('.ticker-track');
  var tickerBtn = $('.ticker-btn');
  var tickerHalf = 0, tickerX = 0, tickerVel = 0, tickerLastY = 0, tickerRaf = 0, tickerSeen = false, tickerT = 0;

  function tickerWanted() {
    return !!(motionOn && wideQuery.matches && tickerSeen && !document.hidden && tickerTrack);
  }
  function tickerKick() {
    if (!tickerWanted() || tickerRaf) return;
    if (!tickerHalf) tickerHalf = tickerTrack.firstElementChild ? tickerTrack.firstElementChild.getBoundingClientRect().width : 0;
    tickerLastY = window.scrollY || 0;
    tickerT = 0;
    tickerRaf = requestAnimationFrame(tickerTick);
  }
  function tickerTick(now) {
    tickerRaf = 0;
    if (!tickerWanted()) return;
    if (!tickerHalf) { tickerHalf = tickerTrack.firstElementChild ? tickerTrack.firstElementChild.getBoundingClientRect().width : 0; if (!tickerHalf) { tickerRaf = requestAnimationFrame(tickerTick); return; } }
    if (!tickerT) tickerT = now;
    var dt = Math.min(64, now - tickerT) / 1000;
    tickerT = now;
    var y = window.scrollY || 0;
    var dy = y - tickerLastY;
    tickerLastY = y;
    tickerVel += (clamp(dy, -70, 110) * 2.6 - tickerVel) * 0.12;
    var paused = tickerBtn && tickerBtn.getAttribute('aria-pressed') === 'true';
    var speed = paused ? 0 : 42 + tickerVel;
    tickerX -= speed * dt;
    if (tickerX <= -tickerHalf) tickerX += tickerHalf;
    if (tickerX > 0) tickerX -= tickerHalf;
    tickerTrack.style.transform = 'translate3d(' + tickerX.toFixed(2) + 'px,0,0)';
    tickerRaf = requestAnimationFrame(tickerTick);
  }
  if (ticker && tickerTrack && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      tickerSeen = entries[0].isIntersecting;
      if (tickerSeen) tickerKick();
    }, { threshold: 0.01 }).observe(ticker);
  }
  if (ticker && tickerBtn) {
    tickerBtn.addEventListener('click', function () {
      var paused = tickerBtn.getAttribute('aria-pressed') === 'true';
      tickerBtn.setAttribute('aria-pressed', paused ? 'false' : 'true');
      ticker.classList.toggle('is-paused', !paused);
    });
  }

  /* ---------- Finale dot burst (once) ---------- */
  var finalEl = $('.final');
  var burstCanvas = finalEl ? $('.final-burst', finalEl) : null;
  var burstRaf = 0, burstDone = false;

  function runBurst() {
    if (!motionOn || burstDone || !finalEl || !burstCanvas) return false;
    var ctx = burstCanvas.getContext ? burstCanvas.getContext('2d') : null;
    if (!ctx) return false;
    burstDone = true;
    var W = finalEl.clientWidth, H = finalEl.clientHeight;
    var s = Math.min(2, window.devicePixelRatio || 1);
    burstCanvas.width = Math.round(W * s);
    burstCanvas.height = Math.round(H * s);
    var btn = $('.btn', finalEl);
    var fr = finalEl.getBoundingClientRect();
    var br = btn ? btn.getBoundingClientRect() : null;
    var ox = br ? br.left + br.width / 2 - fr.left : W / 2;
    var oy = br ? br.top + br.height / 2 - fr.top : H * 0.6;
    var n = W < 600 ? 80 : 130;
    var dots = [];
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 170 + Math.random() * 520;
      dots.push({ x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 140, r: 2 + Math.random() * 3.4, c: i % 4 === 0 ? '#ff4d3d' : i % 4 === 1 ? '#211012' : i % 4 === 2 ? '#c92b1e' : '#ffd466', a: 0.6 + Math.random() * 0.4 });
    }
    var t0 = 0, dur = 950;
    function f(now) {
      if (!t0) t0 = now;
      var el = now - t0;
      var t = Math.min(1, el / dur);
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var e = (1 - Math.exp(-2.4 * (el / 1000))) / 2.4;
      for (var j = 0; j < n; j++) {
        var d = dots[j];
        ctx.globalAlpha = d.a * Math.pow(1 - t, 1.4);
        ctx.fillStyle = d.c;
        ctx.beginPath();
        ctx.arc(d.x + d.vx * e, d.y + d.vy * e + 470 * e * e, d.r * (1 - t * 0.4), 0, 6.283185);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (t < 1) {
        burstRaf = requestAnimationFrame(f);
      } else {
        burstRaf = 0;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, burstCanvas.width, burstCanvas.height);
      }
    }
    burstRaf = requestAnimationFrame(f);
    return true;
  }
  if (finalEl && burstCanvas && 'IntersectionObserver' in window) {
    var burstIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && runBurst()) burstIO.unobserve(finalEl);
      });
    }, { threshold: 0.4 });
    burstIO.observe(finalEl);
  }

  /* ---------- Scroll reveals ---------- */
  var revealEls = $$('.reveal');
  var revealIO = null;
  if (revealEls.length) {
    if (!('IntersectionObserver' in window) || reduceMotion()) {
      revealEls.forEach(function (el) { el.classList.add('is-in'); });
    } else {
      revealIO = new IntersectionObserver(function (entries) {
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
  function revealAll() {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
    visualHosts.forEach(function (h) { h.classList.add('is-in'); });
  }
  /* The closed trust panel clips itself to zero height, so watch its wrapper. */
  var trustWrap = $('#trust .wrap');
  var trustPanel = $('.states-panel');
  if (trustWrap && trustPanel && 'IntersectionObserver' in window && !reduceMotion()) {
    var trustIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { trustPanel.classList.add('is-in'); trustIO.unobserve(trustWrap); }
      });
    }, { threshold: 0.2, rootMargin: '0px 0px -10% 0px' });
    trustIO.observe(trustWrap);
  }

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

  /* ---------- Language switcher: close on link pick, Escape, or outside click ---------- */
  var langSwitch = document.querySelector('details.lang-switch');
  if (langSwitch) {
    langSwitch.addEventListener('click', function (e) { if (e.target.closest('a')) langSwitch.open = false; });
    document.addEventListener('click', function (e) { if (langSwitch.open && !langSwitch.contains(e.target)) langSwitch.open = false; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && langSwitch.open) {
        langSwitch.open = false;
        langSwitch.querySelector('summary').focus();
      }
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
  var navLinks = $$('.nav-main a[href^="#"]');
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

  /* ---------- Scroll engine ---------- */
  function stepHero(y) {
    if (!hero || !heroStage || !wideQuery.matches) return;
    var rect = hero.getBoundingClientRect();
    if (rect.bottom < -80 || rect.top > vh) return;
    var p = clamp(-rect.top / (rect.height || 1), 0, 1);
    heroStage.style.transform = 'perspective(1300px) rotateX(' + (p * 9).toFixed(2) + 'deg) translateY(' + (-p * 36).toFixed(1) + 'px) scale(' + (1 - p * 0.06).toFixed(3) + ')';
    for (var i = 0; i < plx.length; i++) {
      var shift = clamp(y * plx[i].d * 0.04, -30, 30);
      plx[i].el.style.transform = 'translate3d(0,' + shift.toFixed(1) + 'px,0)';
    }
  }

  function stepStory() {
    if (!story) return;
    if (motionOn && wideQuery.matches && storyStage && panels.length === 3) {
      var rect = story.getBoundingClientRect();
      if (rect.bottom < -240 || rect.top > vh + 240) return;
      var range = rect.height - vh;
      if (range <= 0) return;
      var op = rect.top > 0 ? clamp(1 - rect.top / 80, 0, 1) : 1;
      storyStage.style.opacity = op.toFixed(3);
      setStory(clamp(-rect.top / range, 0, 1));
      return;
    }
    computeStory();
  }

  function frame() {
    ticking = false;
    var y = window.scrollY || 0;
    if (header) header.classList.toggle('is-stuck', y > 8);
    if (progress) progress.style.transform = 'scaleX(' + Math.min(1, y / docH).toFixed(4) + ')';
    if (!motionOn) { stepStory(); return; }
    stepHero(y);
    stepStory();
    if (featActive) stepFeat();
    stepCook();
  }
  function requestFrame() {
    if (!ticking) { ticking = true; requestAnimationFrame(frame); }
  }

  function measure() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    docH = Math.max(1, root.scrollHeight - vh);
    featActive = !!(motionOn && trackQuery.matches && featPin && bento);
    if (bento) {
      if (featActive) {
        var prev = bento.style.transform;
        bento.style.transform = 'none';
        var br = bento.getBoundingClientRect();
        featMaxX = Math.max(1, br.width - vw);
        featOffs = [];
        featWids = [];
        for (var i = 0; i < cells.length; i++) {
          var r = cells[i].getBoundingClientRect();
          featOffs.push(r.left - br.left);
          featWids.push(r.width);
        }
        bento.style.transform = prev;
      } else {
        bento.style.transform = '';
        for (var j = 0; j < cells.length; j++) { cells[j].style.transform = ''; cells[j].style.opacity = ''; }
        if (featBar) featBar.style.transform = '';
      }
    }
    tickerHalf = 0;
    if (!motionOn || !wideQuery.matches) resetStory();
  }

  function resetFx() {
    resetStory();
    if (heroStage) heroStage.style.transform = '';
    plx.forEach(function (o) { o.el.style.transform = ''; });
    if (bento) bento.style.transform = '';
    cells.forEach(function (c) { c.style.transform = ''; c.style.opacity = ''; });
    if (featBar) featBar.style.transform = '';
    if (ringFg) ringFg.style.strokeDashoffset = '';
    if (tickerTrack) tickerTrack.style.transform = '';
    if (tickerRaf) { cancelAnimationFrame(tickerRaf); tickerRaf = 0; }
    if (burstRaf) { cancelAnimationFrame(burstRaf); burstRaf = 0; }
    if (burstCanvas) {
      var bc = burstCanvas.getContext ? burstCanvas.getContext('2d') : null;
      if (bc) { bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, burstCanvas.width, burstCanvas.height); }
    }
    if (floodEl && floodEl.getAnimations) floodEl.getAnimations().forEach(function (a) { a.cancel(); });
  }

  function onMotionChange() {
    var on = !reduceQuery.matches && 'IntersectionObserver' in window;
    if (on !== motionOn) {
      motionOn = on;
      root.classList.toggle('motion', on);
      if (!on) {
        resetFx();
        revealAll();
      }
    }
    measure();
    requestFrame();
    tickerKick();
  }
  [reduceQuery, wideQuery, trackQuery].forEach(function (q) {
    if (q.addEventListener) q.addEventListener('change', onMotionChange);
    else if (q.addListener) q.addListener(onMotionChange);
  });

  window.addEventListener('scroll', requestFrame, { passive: true });
  var rsz = 0;
  window.addEventListener('resize', function () {
    requestFrame();
    clearTimeout(rsz);
    rsz = setTimeout(function () { measure(); requestFrame(); tickerKick(); }, 120);
  }, { passive: true });
  window.addEventListener('load', function () { measure(); requestFrame(); tickerKick(); });
  document.addEventListener('visibilitychange', function () { measure(); requestFrame(); tickerKick(); });
  document.addEventListener('toggle', function (e) {
    if (e.target && e.target.tagName === 'DETAILS') { measure(); requestFrame(); }
  }, true);

  setStep(0);
  measure();
  if (!motionOn || !('IntersectionObserver' in window)) {
    if (!('IntersectionObserver' in window)) { revealEls.forEach(function (el) { el.classList.add('is-in'); }); visualHosts.forEach(function (h) { h.classList.add('is-in'); }); }
  }
  requestFrame();
})();

/* Table cards on phones: copy each column heading onto its cells as a label. */
(function () {
  function tableLabels() {
    var tables = document.querySelectorAll('table.compare');
    for (var t = 0; t < tables.length; t++) {
      var heads = tables[t].querySelectorAll('thead th');
      var rows = tables[t].querySelectorAll('tbody tr');
      for (var r = 0; r < rows.length; r++) {
        var cells = rows[r].children;
        for (var c = 1; c < cells.length; c++) {
          if (heads[c] && !cells[c].getAttribute('data-label')) {
            cells[c].setAttribute('data-label', heads[c].textContent.replace(/\s+/g, ' ').trim());
          }
        }
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tableLabels);
  else tableLabels();
})();

/* App reviews carousel on the landing page. The section, its styles and its six language
   labels live in reviews.js, which this loader starts after the rest of the page script. */
(function () {
  if (document.getElementById('reviews')) return;
  var tag = document.querySelector('script[src*="assets/app.js"]');
  var src = (tag && tag.getAttribute('src')) || '/landing/assets/app.js';
  var s = document.createElement('script');
  s.src = src.replace(/app\.js(\?.*)?$/, 'reviews.js?v=1');
  if (s.src.indexOf('reviews.js') !== -1) document.head.appendChild(s);
})();
