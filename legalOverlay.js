// legalOverlay.js – in-page policy dialog for the static landing and SEO pages.
// Loads legal.js (the single source of truth) on demand and shows one policy
// without leaving the page. Does not depend on app.js or the landing assets.
(function () {
  'use strict';

  var self = document.currentScript;
  var legalUrl = self && self.src ? new URL('legal.js', self.src).href : '/legal.js';
  var loading = null, ready = null, ui = null, lastFocus = null;
  var labels = { privacy: 'Privacy Policy', terms: 'Terms and Conditions', cookies: 'Cookie Policy' };

  var css = [
    '.legal-ov{--acc:var(--coral-deep,#b8301f);position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(33,16,18,.6);font-family:var(--body,ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",sans-serif);color:var(--ink,#2a1517);line-height:1.55;text-align:start}',
    '.legal-ov[hidden]{display:none!important}',
    '.legal-card{display:flex;flex-direction:column;width:min(42rem,100%);max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);background:var(--milk,#fff);color:var(--ink,#2a1517);border-radius:20px;box-shadow:0 24px 70px rgba(20,8,10,.38);overflow:hidden;border:1px solid rgba(33,16,18,.12)}',
    '.legal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 12px;border-bottom:1px solid rgba(33,16,18,.12);flex:none}',
    '.legal-titles{min-width:0}',
    '.legal-head h2{margin:0;font:800 clamp(1.2rem,4.4vw,1.45rem)/1.15 var(--display,inherit);letter-spacing:-.02em;color:var(--ink,#2a1517)}',
    '.legal-updated{margin:4px 0 0;font-size:.8rem;color:var(--quiet,#7a6466)}',
    '.legal-close{flex:none;width:44px;height:44px;margin:-6px -8px 0 0;border:0;border-radius:50%;background:rgba(33,16,18,.06);color:var(--ink,#2a1517);font:400 1.7rem/1 system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;padding:0}',
    '.legal-close:hover{background:rgba(33,16,18,.12)}',
    '.legal-close:focus-visible{outline:2px solid var(--acc);outline-offset:2px}',
    '.legal-body{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:4px 20px 22px;font-size:1rem;line-height:1.58;flex:1 1 auto;min-height:0}',
    '.legal-body:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}',
    '.legal-body h4{margin:18px 0 6px;font:700 1rem/1.3 var(--display,inherit);letter-spacing:-.01em;color:var(--ink,#2a1517)}',
    '.legal-body p,.legal-body li{margin:0 0 .55rem;font-size:.95rem;line-height:1.58;color:#3a2426}',
    '.legal-body ul{margin:0 0 .6rem;padding-inline-start:1.25rem}',
    '.legal-body li{margin-bottom:.35rem}',
    '.legal-body a{color:var(--acc);font-weight:650;text-decoration:underline;text-underline-offset:2px}',
    '.legal-loading{margin:18px 0;color:var(--quiet,#7a6466)}',
    '@media (max-width:600px){.legal-ov{padding:8px}.legal-card{width:100%;max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px);border-radius:18px}.legal-head{padding:14px 16px 10px}.legal-body{padding:2px 16px 18px}}'
  ].join('');

  function loadLegal() {
    if (ready) return Promise.resolve(ready);
    if (!loading) {
      loading = import(legalUrl).then(function (mod) {
        if (!mod || !mod.LEGAL) throw new Error('Legal text missing');
        ready = mod.LEGAL;
        return ready;
      }).catch(function (err) {
        loading = null;
        throw err;
      });
    }
    return loading;
  }

  function ensureStyle() {
    if (document.getElementById('legalOverlayStyle')) return;
    var st = document.createElement('style');
    st.id = 'legalOverlayStyle';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  function build() {
    if (ui) return ui;
    ensureStyle();
    var root = document.createElement('div');
    root.className = 'legal-ov';
    root.hidden = true;
    root.innerHTML = '<div class="legal-card" role="dialog" aria-modal="true" aria-labelledby="legalPolicyTitle"><div class="legal-head"><div class="legal-titles"><h2 id="legalPolicyTitle"></h2><p class="legal-updated"></p></div><button type="button" class="legal-close" aria-label="Close policy">&times;</button></div><div class="legal-body" tabindex="0"></div></div>';
    document.body.appendChild(root);
    ui = {
      root: root,
      title: root.querySelector('#legalPolicyTitle'),
      updated: root.querySelector('.legal-updated'),
      body: root.querySelector('.legal-body'),
      close: root.querySelector('.legal-close')
    };
    root.addEventListener('click', function (e) {
      if (e.target === root) close();
    });
    ui.close.addEventListener('click', close);
    return ui;
  }

  function close() {
    if (!ui || ui.root.hidden) return;
    ui.root.hidden = true;
    document.documentElement.style.removeProperty('overflow');
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { try { lastFocus.focus(); } catch (e2) { } }
    }
    lastFocus = null;
  }

  function openPolicy(key) {
    if (!labels[key] && key !== 'privacy' && key !== 'terms' && key !== 'cookies') return;
    if (!ui || ui.root.hidden) lastFocus = document.activeElement;
    var w = build();
    w.root.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    w.title.textContent = labels[key] || '';
    w.updated.textContent = '';
    w.body.innerHTML = '<p class="legal-loading">Loading\u2026</p>';
    try { w.close.focus({ preventScroll: true }); } catch (e) { w.close.focus(); }
    loadLegal().then(function (LEGAL) {
      var item = LEGAL && LEGAL[key];
      if (!item || !item.h) throw new Error('Unknown policy');
      if (w.root.hidden) return;
      w.title.textContent = item.t;
      w.updated.textContent = 'Updated ' + LEGAL.date;
      w.body.innerHTML = item.h;
      w.body.scrollTop = 0;
    }).catch(function () {
      if (w.root.hidden) return;
      w.body.innerHTML = '<p class="legal-loading">Couldn\u2019t load the legal text. Check your connection and try again.</p>';
    });
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-lg]') : null;
    if (!a) return;
    // Leave the app's own legalSheet links (inside .sheet) to app.js.
    if (a.closest('.sheet')) return;
    e.preventDefault();
    openPolicy(a.getAttribute('data-lg'));
  });

  document.addEventListener('keydown', function (e) {
    if (!ui || ui.root.hidden) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    var focusable = Array.prototype.filter.call(
      ui.root.querySelectorAll('button, a[href], [tabindex="0"]'),
      function (el) { return el.getClientRects().length > 0; }
    );
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !ui.root.contains(active)) { e.preventDefault(); last.focus(); }
    } else if (active === last || !ui.root.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  });
})();
