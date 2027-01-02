import './menu.js';
import './ui.js';
import { HELP } from './help.js';
import { db, today, requestPersistence, autoRestore, setOnChange, scheduleAutoBackup } from './db.js';
import { parseIngredients, reprice } from './ingredientParser.js';
import { findRecipe, mealById, randomMeal } from './recipeFinder.js';
import * as cloud from './cloud.js';
import * as referral from './referral.js';
import { INVITE_NUDGE_KEY, normalizeInviteNudge, shouldShowInviteNudge, snoozeInviteNudge, markSharedInviteNudge, setDisabledInviteNudge } from './inviteNudge.js';
import { FEEDBACK_KEY, MAX_COMMENT, normalizeFeedbackState, shouldShowFeedback, markAskedFeedback, snoozeFeedback, normalizeRating, validateFeedback } from './feedback.js';
import { resolveUnits, learn, loadProfiles } from './units.js';
import { loadEngine, engine } from './engine.js';
import * as habits from './habits.js';
import { classifyFast, loadKnown, loadOverrides, setOverride } from './foodcheck.js';
import * as push from './push.js';
import { dayLabel, dayName, weekdayOf } from './reminders.mjs';
import { splitSteps, detectTimers, fmtTime } from './steps.js';
import * as timers from './timers.js';
import { loadCorrections, learn as learnCorr } from './corrections.js';
import { UNITS, convertAmount, deductIngredientsFromPantry, checkUpcomingMenuShortages, restockFromGrocery, groceryText, planScale, isStaple, nk, pkgFor, setPrefs, sizeText, stockInMany } from './inventoryEngine.js';
import * as sv from './saver.js';
import { stamp, left, status, LOCS, LOCL, backfill, loadShelf, learnShelf, diffD } from './shelf.js';
import { ic, ib, badge } from './icons.js';
import * as pk from './passkey.js';
import * as diet from './diet.js';
import { clean, cleanText } from './sanitize.js';
import { collectExportData, toText as exportText, toCSV as exportCSV, toICS as exportICS, parseExport, readImportFile, applyImport, suggestedName, downloadFile } from './dataPort.js';
import { findMakeable } from './cookNow.js';
import { grocerySection, groupBySection, SECTION_LABELS } from './grocerySections.js';
import { PRICE_KEY, priceKey, normalizePrices, estimateWeekly, formatEstimate } from './costEstimate.js';
import { curLang, initLang, setLang, clearLang, LANGS, langName, isAuto, isRtl, trList, trCached, startTranslate, catalogText } from './i18n.js'; import { combo } from './combo.js';
const legal = () => import('./legal.js');
let DP = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); DP = e });
addEventListener('appinstalled', () => { DP = null; toast('Prepd installed') });
const UA = navigator.userAgent, IOS = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const q1 = n => +(+n).toFixed(1);
const lk = s => String(s || '').trim().toLowerCase();
const unitSel = (id, sel = 'g', extra = '', list = UNITS) => `<select ${id ? `id="${id}"` : ''} ${/aria-label/.test(extra) ? '' : 'aria-label="Unit"'} ${extra}>${list.map(u => `<option value="${u}"${u === sel ? ' selected' : ''}>${u === 'l' ? 'L' : u}</option>`).join('')}</select>`;
const $ = (s, r = document) => r.querySelector(s), m = $('#m');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
const hostOf = u => { try { return new URL(u).hostname.replace('www.', '') } catch { return '' } };
const link = u => { u = safeUrl(u); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" style="color:var(--acc)">${esc(hostOf(u))}</a>` : '' };
const okUnit = u => UNITS.includes(u) ? u : 'g';
const safeId = id => /^[A-Za-z0-9_-]{1,60}$/.test(String(id || '')) ? String(id) : '';
const clampQty = v => { v = +v; return Number.isFinite(v) ? Math.max(0, Math.min(100000, v)) : 0 };
const normIngredients = list => (Array.isArray(list) ? list : []).slice(0, 200).filter(i => i && typeof i.name === 'string').map(i => ({ name: clean(i.name), qty: clampQty(i.qty), unit: okUnit(String(i.unit || '')) })).filter(i => i.name);
const normSteps = list => (Array.isArray(list) ? list : []).slice(0, 200).filter(s => typeof s === 'string').map(s => cleanText(s, 1000)).filter(Boolean);
const pwField = (id, ph, ac) => `<div style="position:relative"><input id="${id}" type="password" placeholder="${ph}" autocomplete="${ac}" maxlength="128" style="padding-inline-end:3rem"><button type="button" class="r" data-pv="1" aria-label="Show password" aria-pressed="false" style="position:absolute;inset-inline-end:.3rem;top:.25rem;padding:.55rem .6rem;color:var(--mute)">${ic('eye', 20)}</button></div>`;
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-pv]'); if (!b) return;
  e.stopPropagation();
  const i = b.previousElementSibling; if (!i || i.tagName !== 'INPUT') return;
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.setAttribute('aria-pressed', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  b.innerHTML = ic(show ? 'eye-off' : 'eye', 20);
  try { i.focus({ preventScroll: true }) } catch { }
}, true);
let errs = [], errShown = 0;
function errorScreen(title, msg) {
  if (errShown) return; errShown = 1;
  const el = document.createElement('div'); el.className = 'wel'; el.style.zIndex = '95';
  el.innerHTML = `<div class="logo"><svg viewBox="0 0 32 32" width="34" height="34"><circle cx="16" cy="18" r="11" fill="var(--acc)"/><path d="M16 8c-1-3-4-4-6-3 2 0 3 1 3 3-2 0-4 1-5 2 3-1 6 0 8-1 2 1 5 0 8 1-1-1-3-2-5-2 0-2 1-3 3-3-2-1-5 0-6 3z" fill="#2fb36b"/></svg>Prepd</div><div class="wslide" style="flex:none"><div class="big">${ic('triangle-alert', 48)}</div><h2>${esc(title)}</h2><p>${esc(msg)}</p></div><button id="e1" style="width:100%">Reload</button><button class="g" id="e2" style="width:100%;margin-top:.5rem">Clear app cache and reload</button><p style="color:var(--mute);font-size:.8rem;text-align:center;margin:.8rem 0 0">Your meals, pantry and lists stay on this device. Clearing the cache doesn’t delete them.</p>`;
  document.body.append(el);
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'e1') return location.reload();
    if (b.id === 'e2') {
      b.disabled = true; b.textContent = 'Clearing…';
      try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k) } catch { }
      location.reload();
    }
  };
}
const soft = e => /fetch|network|load failed|abort|ResizeObserver|Script error|timed? ?out/i.test(String(e?.message || e || ''));
const bump = e => {
  console.error(e); if (soft(e)) return;
  const n = Date.now(); errs = errs.filter(t => n - t < 30000); errs.push(n);
  if (errs.length >= 3) errorScreen('Something went wrong', 'Prepd hit a problem it couldn’t recover from. Reloading usually fixes it.');
};
addEventListener('error', e => { if (e.target && e.target !== window) return; bump(e.error || e.message) });
addEventListener('unhandledrejection', e => bump(e.reason));
const empty = (i, t, s = '') => `<div class="empty"><span class="ei">${ic(i, 32)}</span><b>${t}</b>${s}</div>`;
const SLOTS = [['breakfast', 'Breakfast', '--b', 'sun'], ['lunch', 'Lunch', '--l', 'plate'], ['dinner', 'Dinner', '--d', 'moon']];
const CUIS = [['indian', 'Indian'], ['american', 'American'], ['eastasian', 'East Asian'], ['seasian', 'Southeast Asian'], ['mideast', 'Middle Eastern'], ['latin', 'Latin American'], ['african', 'African'], ['europe', 'European']];
const iso = d => d.toLocaleDateString('sv');
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d) };
const monday = s => addDays(s, -((new Date(s + 'T12:00').getDay() + 6) % 7));
const fmt = (s, o) => new Date(s + 'T12:00').toLocaleDateString(curLang(), o);
const kcal = (r, sc = 1) => Math.round((r.ingredients || []).reduce((a, i) => a + (+(i.macros && i.macros.calories) || 0), 0) * sc);
const recMap = async ids => { const u = [...new Set(ids)].filter(x => x != null); return u.length ? new Map((await db.recipes.bulkGet(u)).filter(Boolean).map(r => [r.id, r])) : new Map() };
const ICON = { plan: '<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>', pantry: '<path d="M8 3h8v3H8zM6 6h12v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM6 11h12"/>', settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>', grocery: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>' };
let tab = 'plan', sel = today(), SHARED = false;
let VIEW = (() => { try { return localStorage.getItem('prepd_view') === 'week' ? 'week' : 'day' } catch { return 'day' } })();
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const dirSign = () => isRtl(curLang()) ? -1 : 1;
const PERF = /[?&]perf\b/.test(location.search);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const spring = (x, v, to, set, tok, r = .38, z = 1) => new Promise(res => {
  if (reduce) { set(to); return res() }
  const k = (6.2832 / r) ** 2, c = 2 * z * Math.sqrt(k); let t0 = performance.now();
  const f = t => {
    if (tok.dead) return res();
    const dt = Math.min(.032, (t - t0) / 1000); t0 = t; v += (-k * (x - to) - c * v) * dt; x += v * dt; set(x);
    if (Math.abs(x - to) < .002 && Math.abs(v) < .02) { set(to); res() } else requestAnimationFrame(f)
  };
  requestAnimationFrame(f)
});
function swipeStrip(wk, onShift, init, onNear) {
  const ds = [...wk.querySelectorAll('.d')]; if (!ds.length) return;
  const C = (ds.length - 1) / 2;
  let x0 = 0, y0 = 0, on = 0, drag = 0, cx = [], W = 1, mid = 0, px = 0, off = 0, amt = 0, o0 = 0, a0 = 0, hist = [], tok = { dead: true }, near = C;
  const measure = () => { const l = wk.getBoundingClientRect().left; W = wk.offsetWidth || 1; mid = l + W / 2; cx = ds.map(d => l + d.offsetLeft + d.offsetWidth / 2) };
  const apply = () => {
    let n = C, b = 1e9;
    ds.forEach((d, i) => {
      const p = cx[i] + off, q = (p - px) / W, g = Math.exp(-q * q / .04), s = 1 + (.2 - .4 * g) * amt;
      d.style.transform = off || amt ? `translateX(${off}px) scale(${s})` : '';
      const e = Math.abs(p - mid); if (e < b) { b = e; n = i }
    });
    if (n !== near) { near = n; ds.forEach((d, i) => d.classList.toggle('sel', i === n)); onNear && onNear(n) }
  };
  const settle = v => {
    tok.dead = true; tok = { dead: false }; const t = tok; measure(); wk.classList.add('g');
    Promise.all([spring(off, v, 0, x => { off = x; apply() }, t), spring(amt, 0, 0, x => { amt = x; apply() }, t, .3)]).then(() => { if (!t.dead) { off = 0; amt = 0; apply(); wk.classList.remove('g') } });
  };
  wk.onpointerdown = e => {
    if (e.pointerType === 'mouse' && e.button) return;
    tok.dead = true; measure(); x0 = e.clientX; y0 = e.clientY; px = e.clientX; on = 1; drag = 0; hist = []; o0 = off; a0 = amt;
  };
  wk.onpointermove = e => {
    if (!on) return; const dx = e.clientX - x0;
    if (!drag) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(e.clientY - y0) > Math.abs(dx)) { on = 0; if (off || amt) settle(0); return }
      drag = 1; wk.classList.add('g'); try { wk.setPointerCapture(e.pointerId) } catch { }
    }
    px = e.clientX; off = o0 + dx; amt = Math.max(a0, Math.min(1, (Math.abs(dx) - 8) / 24));
    hist.push([e.timeStamp, e.clientX]); if (hist.length > 6) hist.shift(); apply();
  };
  const end = e => {
    if (!on) return; on = 0;
    if (!drag) { if (off || amt) settle(0); return }
    drag = 0; if (e.type === 'pointercancel') return settle(0);
    const a = hist[0], b = hist[hist.length - 1], v = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0;
    const iw = ds[0].offsetWidth || 40, p = -(off + (v / 1000) * 99) / iw * dirSign();
    let n = Math.abs(p) < .35 ? 0 : Math.sign(p) * Math.max(1, Math.round(Math.abs(p)));
    n = Math.max(-6, Math.min(6, n));
    if (n) onShift(n, { off: off + n * iw, amt, v, px }); else settle(v);
  };
  wk.onpointerup = end; wk.onpointercancel = end;
  if (init) { off = init.off; amt = init.amt; px = init.px; measure(); apply(); settle(init.v) }
}
let CARRY = null;
let KITCHEN = true;
let GROUP_GROCERY = true;
async function setKitchen(on) {
  KITCHEN = on; await db.appSettings.put({ key: 'features', value: { kitchen: on } });
  if (on) loadEngine().then(() => { Promise.all([healPantry(), backfill()]).then(r => r.some(Boolean) && tab === 'pantry' && render()); syncSoon() });
}
const notifState = () => typeof Notification !== 'undefined' ? Notification.permission : 'denied';
const pop = (el, dx = 0) => !reduce && el.animate([{ opacity: 0, transform: `translateX(${dx}px) translateY(${dx ? 0 : 10}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1)' });
function burst(el) {
  if (reduce || !el) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, cols = ['var(--cf1)', 'var(--cf2)', 'var(--cf3)', 'var(--cf4)', 'var(--cf5)'];
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('span'), a = i / 10 * Math.PI * 2, d = 50 + Math.random() * 45;
    s.className = 'bp'; s.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % cols.length]};border-radius:${i % 2 ? '50%' : '.2rem'};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 30}px;--r:${(Math.random() - .5) * 180}deg`;
    document.body.append(s); setTimeout(() => s.remove(), 650);
  }
}
const who = () => cloud.username() || localStorage.getItem('prepd_username') || '';
const SEED = Math.floor(Math.random() * 1000); let SOONN = 0;
function helloCard(todayPlans, groceryN, eaten, planned, nudge, checkDue) {
  const h = new Date().getHours(), meal = h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner', done = new Set(todayPlans.map(p => p.slot));
  const qs = [`What’s for ${meal}?`, `Plan ${meal} yet?`, 'What are we cooking?', 'Anything planned today?', `Got ${meal} figured out?`, 'What sounds good today?'];
  const shopDay = habits.usualDays().includes(weekdayOf(Date.now(), habits.get().tz));
  const line = done.size >= 3 ? ['All three meals are planned.', 'Today is fully planned.'][SEED % 2] : (groceryN >= 4 || (shopDay && groceryN >= 1)) ? `${groceryN} item${groceryN > 1 ? 's' : ''} on your grocery list.` : qs[SEED % qs.length];
  const wdName = dayName(weekdayOf(Date.now(), habits.get().tz));
  const line2 = nudge && nudge.send ? (nudge.type === 'checkin' ? 'Time for a quick pantry check.' : `${wdName} is usually a planning day. Plan the week?`) : line;
  const next = !done.has(meal) ? meal : SLOTS.map(s => s[0]).find(k => !done.has(k));
  const chips = [SOONN && KITCHEN ? `<button class="cp" data-go="pantry">Use soon (${SOONN})</button>` : '', next ? `<button class="cp" data-chipadd="${next}">Plan ${next}</button>` : '',
  !KITCHEN ? '' : checkDue ? `<button class="cp" data-ck="1">Pantry check</button>` : `<button class="cp" data-go="pantry">Pantry</button>`, `<button class="cp" data-go="grocery">Grocery${groceryN ? ` (${groceryN})` : ''}</button>`, `<button class="cp" data-rcp="1">Recipes</button>`,
  KITCHEN ? `<button class="cp" data-cooknow="1">Cook now</button>` : '',
  cloud.enabled && !cloud.signedIn() ? `<button class="cp" data-acct="1">Back up my data</button>` : '',
  nudge && nudge.send ? `<button class="cp ghost" data-dismiss="1">Not now</button>` : ''].join('');
  const pct = planned ? Math.min(100, Math.round(eaten / planned * 100)) : 0;
  return `<div class="hello"><div class="hi">Hey <span data-nt>${esc(who() || 'there')}</span></div><div class="hq">${line2}</div>${planned ? `<div class="dayb"><div class="dl"><span>${eaten.toLocaleString()} eaten</span><span>${planned.toLocaleString()} kcal planned today</span></div><div class="bt"><div class="bf" style="width:${pct}%"></div></div></div>` : ''}<div class="chips">${chips}</div></div>`;
}
function toast(t) { const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.setAttribute('aria-live', 'polite'); e.setAttribute('aria-atomic', 'true'); e.textContent = t; document.body.append(e); requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('on'))); setTimeout(() => { e.classList.remove('on'); setTimeout(() => e.remove(), 400) }, 2600) }
const head = (t, s = '') => { $('#t').textContent = t; $('#s').textContent = s };
const sheetStack = [];
addEventListener('keydown', e => { if (e.key === 'Escape') sheetStack[sheetStack.length - 1]?.close() });
const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let sheetTitleSeq = 0;
function sheet(html, onclose) {
  const sc = document.createElement('div'), sh = document.createElement('div'); sc.className = 'scrim'; sh.className = 'sheet';
  const prevFocus = document.activeElement;
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.tabIndex = -1;
  sh.innerHTML = `<div class="grab"><i></i><button class="x" type="button" aria-label="Close">✕</button></div><div class="sb">${html}</div>`;
  const sb = $('.sb', sh);
  const markErr = el => { if (!el || el.nodeType !== 1) return; if (el.matches?.('.err')) { if (!el.hasAttribute('role')) el.setAttribute('role', 'alert'); if (!el.hasAttribute('aria-live')) el.setAttribute('aria-live', 'assertive'); } el.querySelectorAll?.('.err').forEach(markErr) };
  const syncTitle = () => {
    const h = $('.sb h3', sh);
    if (h) { if (!h.id) h.id = 'stitle-' + (++sheetTitleSeq); sh.setAttribute('aria-labelledby', h.id); sh.removeAttribute('aria-label') }
    else if (!sh.hasAttribute('aria-labelledby')) sh.setAttribute('aria-label', 'Dialog');
  };
  syncTitle(); markErr(sb);
  let mo = null; try {
    mo = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { markErr(n); if (n.nodeType === 1 && (n.matches?.('h3') || n.querySelector?.('h3'))) syncTitle() } syncTitle() });
    mo.observe(sb, { childList: true, subtree: true });
  } catch { }
  document.body.append(sc, sh);
  requestAnimationFrame(() => requestAnimationFrame(() => { sc.classList.add('on'); sh.classList.add('on') }));
  const focusables = () => [...sh.querySelectorAll(FOCUSABLE)].filter(el => !el.hidden && el.style.display !== 'none' && !el.closest('[hidden]'));
  let api, closed = 0, locked = false;
  const close = () => {
    if (closed || locked) return; closed = 1; try { mo?.disconnect() } catch { }
    const i = sheetStack.indexOf(api); if (i >= 0) sheetStack.splice(i, 1);
    sc.classList.remove('on'); sh.classList.remove('on'); sh.style.transform = '';
    setTimeout(() => { sc.remove(); sh.remove() }, 360);
    try { if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus({ preventScroll: true }) } catch { }
    onclose && onclose();
  };
  sc.onclick = close; const g = $('.grab', sh); let y0, ly, lt, v = 0, on = 0;
  g.onpointerdown = e => { if (e.target.closest('.x') || locked) return; try { g.setPointerCapture(e.pointerId) } catch { } on = 1; y0 = ly = e.clientY; lt = e.timeStamp; sh.style.transition = 'none' };
  g.onpointermove = e => { if (!on) return; const dy = e.clientY - y0; v = (e.clientY - ly) / (e.timeStamp - lt || 1); ly = e.clientY; lt = e.timeStamp; sh.style.transform = `translateY(${dy > 0 ? dy : dy * .25}px)` };
  g.onpointerup = e => { if (!on) return; on = 0; sh.style.transition = ''; const dy = e.clientY - y0; if (dy + v * 99 > 140 && !locked) close(); else sh.style.transform = '' };
  sh.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const f = focusables(); if (!f.length) { e.preventDefault(); sh.focus(); return }
    const first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || !sh.contains(a))) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && (a === last || !sh.contains(a))) { e.preventDefault(); first.focus() }
  });
  api = { el: sh, close, q: s => $(s, sh), lock: v => { locked = !!v } };
  sheetStack.push(api); $('.x', sh).onclick = close;
  setTimeout(() => { if (closed) return; const target = focusables().find(el => sb.contains(el)) || focusables()[0] || sh; try { target.focus({ preventScroll: true }) } catch { } }, 0);
  return api;
}
const busy = (b, on, t) => { b.disabled = on; b.innerHTML = on ? `<span class="sp"></span>${t}` : t };
let HM = null;
addEventListener('pointerdown', e => { if (HM && !HM.contains(e.target)) { HM.remove(); HM = null } }, true);
function holdMenu(root, sel, label, onPick) {
  let t, x0 = 0, y0 = 0, fired = 0;
  const stop = () => clearTimeout(t);
  root.addEventListener('pointerdown', e => {
    fired = 0; const c = e.target.closest(sel); if (!c) return; x0 = e.clientX; y0 = e.clientY; stop();
    t = setTimeout(() => {
      fired = 1; navigator.vibrate?.(12);
      const mn = document.createElement('div'); mn.className = 'ddm';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ddo'; b.style.color = 'var(--warn)'; b.textContent = label; mn.append(b); document.body.append(mn); HM = mn;
      const r = c.getBoundingClientRect(); mn.style.minWidth = '11rem';
      mn.style.left = Math.max(8, Math.min(r.left, innerWidth - mn.offsetWidth - 8)) + 'px';
      mn.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - mn.offsetHeight - 8)) + 'px';
      requestAnimationFrame(() => mn.classList.add('on'));
      b.onclick = () => { mn.remove(); HM = null; onPick(c) };
    }, 450);
  });
  root.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop() });
  root.addEventListener('pointerup', stop); root.addEventListener('pointercancel', stop);
  root.addEventListener('click', e => { if (fired && e.target.closest(sel)) { fired = 0; e.stopPropagation(); e.preventDefault() } }, true);
}
let GH = [], MH = new Set();
async function loadGH() {
  const v = (await db.appSettings.get('gHist'))?.value;
  if (Array.isArray(v)) GH = v;
  else {
    const seen = new Set(); GH = [];
    for (const i of await db.groceryList.toArray()) if (!i.auto && !seen.has(lk(i.name))) { seen.add(lk(i.name)); GH.push({ name: i.name, qty: i.qty, unit: i.unit, note: i.note || '', n: 1 }) }
    if (GH.length) await saveSet('gHist', GH);
  }
  MH = new Set((await db.appSettings.get('mealHide'))?.value || []);
}
function ghAdd(name, qty, unit, note) {
  const k = lk(name); if (!k) return;
  const i = GH.findIndex(x => lk(x.name) === k), e = i >= 0 ? GH.splice(i, 1)[0] : { n: 0 };
  GH.unshift({ name: String(name).trim(), qty, unit, note: note || '', n: (e.n || 0) + 1 });
  if (GH.length > 200) GH.length = 200;
  saveSet('gHist', GH);
}
const gSug = (q, ok) => q ? GH.filter(x => { const k = lk(x.name); return k.includes(q) && ok(k) }).sort((a, b) => (lk(b.name).startsWith(q) - lk(a.name).startsWith(q)) || (b.n || 0) - (a.n || 0)).slice(0, 6) : [];
function gAuto(sh) {
  const open = new Set(), done = new Map();
  const draw = () => {
    const g = sh.q('#sg'), n = sh.q('#nm'); if (!g || !n) return; const q = lk(n.value);
    g.innerHTML = gSug(q, k => !open.has(k) && (k !== q || done.has(k))).map(x => `<button class="cp" data-gp="${esc(x.name)}">${esc(x.name)}${done.has(lk(x.name)) ? ' ↺' : ''}</button>`).join('');
  };
  db.groceryList.toArray().then(rs => {
    for (const i of rs) {
      if (lid(i) !== ACTIVE) continue; const k = lk(i.name);
      if (!i.checked) open.add(k); else { const p = done.get(k); if (!p || (i.doneAt || 0) > (p.doneAt || 0)) done.set(k, i) }
    }
    draw();
  }).catch(() => { });
  holdMenu(sh.el, '[data-gp]', 'Remove suggestion', c => { GH = GH.filter(x => lk(x.name) !== lk(c.dataset.gp)); saveSet('gHist', GH); draw() });
  const tap = name => {
    const k = lk(name), it = done.get(k); if (!it || open.has(k)) return false;
    done.delete(k); open.add(k);
    db.groceryList.update(it.id, { checked: 0, doneAt: null }).then(() => { sh.close(); toast(`${name} moved back onto your list`); render() });
    return true;
  };
  return { draw, tap };
}
let HSEEN = new Set();
async function loadHelp() { HSEEN = new Set((await db.appSettings.get('helpSeen'))?.value || []) }
const hItem = (k, o) => `<details class="fold"${o ? ' open' : ''}><summary>${HELP[k].t}</summary><ul class="hlp">${HELP[k].b.map(x => `<li>${x}</li>`).join('')}</ul></details>`;
function helpSheet(key) {
  const ks = Object.keys(HELP).filter(k => KITCHEN || !HELP[k].k), f = ks.includes(key) ? key : 'plan';
  const sh = sheet(`<h3>Help</h3><div class="note">How things work. Tap a topic to open it.</div>${hItem(f, 1)}${ks.filter(k => k !== f).map(k => hItem(k)).join('')}<button class="g" id="ok" style="width:100%">Got it</button>`);
  sh.el.onclick = e => { if (e.target.id === 'ok') sh.close() };
}
function tipSheet(key) {
  const h = HELP[key]; if (!h) return;
  const sh = sheet(`<h3>${h.t}</h3><ul class="hlp">${h.b.map(x => `<li>${x}</li>`).join('')}</ul><button id="ok" style="width:100%">Got it</button><button class="g" id="more" style="width:100%;margin-top:.5rem">More help</button>`);
  sh.el.onclick = e => {
    if (e.target.id === 'ok') sh.close();
    if (e.target.id === 'more') { sh.close(); setTimeout(() => helpSheet(key), 380) }
  };
}
const tipPending = new Set();
function firstUse(key, delay = 650) {
  if (!HELP[key] || HSEEN.has(key) || tipPending.has(key)) return;
  tipPending.add(key);
  const show = () => {
    if (HSEEN.has(key)) { tipPending.delete(key); return }
    if (sheetStack.length) { setTimeout(show, 400); return }
    tipPending.delete(key);
    if (HSEEN.has(key)) return;
    HSEEN.add(key); saveSet('helpSeen', [...HSEEN]);
    tipSheet(key);
  };
  setTimeout(show, delay);
}
async function legalSheet(k) {
  let x; try { x = await legal() } catch { toast('Couldn’t load the legal text. Check your connection and try again.'); return }
  const { LEGAL } = x, l = LEGAL[k]; if (!l) return;
  const sh = sheet(`<h3>${l.t}</h3><div class="note">Updated ${LEGAL.date}</div><div class="lg">${l.h}</div><button class="g" id="ok" style="width:100%;margin-top:.6rem">Close</button>`);
  sh.el.onclick = e => {
    if (e.target.id === 'ok') return sh.close();
    const a = e.target.closest('[data-lg]'); if (a) { e.preventDefault(); sh.close(); setTimeout(() => legalSheet(a.dataset.lg), 380) }
  };
}
const NOTICE = '42';
const seenNotice = () => { try { return localStorage.getItem('prepd_notice') === NOTICE } catch { return true } };
const markNotice = () => { try { localStorage.setItem('prepd_notice', NOTICE) } catch { } };
function updateNotice() {
  if (seenNotice() || cloud.signedIn()) return;
  if (sheetStack.length) return void setTimeout(updateNotice, 4000);
  let acct = false; try { acct = !!localStorage.getItem('prepd_owner') } catch { }
  const pol = '<ul class="hlp"><li>Accounts and backups now run on Cloudflare instead of Supabase.</li><li>Creating an account now asks you to confirm you’re 13 or older and to agree to the Terms, Privacy Policy and Cookie Policy.</li><li>We added details on how passwords and sign-ins are protected.</li></ul>';
  const sh = sheet(acct
    ? `<h3>We moved to a new database</h3><div class="note">Your meals, pantry and lists are still on this device. Your old account didn’t move across, so you’re signed out.</div><h4>What to do</h4><ol class="hlp"><li>Tap Create account below.</li><li>Use the same username and password you had before. The same username keeps your data and uploads it to your new backup.</li><li>Don’t clear your browser data first.</li><li>Add your passkeys again in Settings afterward.</li></ol><h4>Privacy Policy changes</h4>${pol}<div class="f" style="margin-bottom:.5rem"><button id="ca">Create account</button><button class="g" id="si">Sign in</button></div><button class="g" id="pp" style="width:100%">Read Privacy Policy</button><button class="r" id="ok" style="width:100%">Not now</button>`
    : `<h3>We updated our Privacy Policy</h3><div class="note">Nothing changes for your data. It stays on this device unless you make an account.</div>${pol}<button id="pp" style="width:100%">Read Privacy Policy</button><button class="g" id="ok" style="width:100%;margin-top:.5rem">Got it</button>`, markNotice);
  sh.el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ca') { sh.close(); setTimeout(() => authSheet('signup', { done: () => render() }), 380) }
    else if (b.id === 'si') { sh.close(); setTimeout(() => authSheet('signin'), 380) }
    else if (b.id === 'pp') legalSheet('privacy');
    else if (b.id === 'ok') sh.close();
  };
}
const topic = () => tab === 'plan' ? (VIEW === 'week' ? 'week' : 'plan') : tab;
let lastPull = 0, pulling = false;
async function syncNow() {
  if (pulling) return 'busy'; pulling = true;
  try {
    if (!cloud.enabled || !await cloud.init()) return 'off';
    if (!cloud.signedIn()) return 'anon';
    const r = await cloud.sync();
    if (r === 'pulled') await loadPrefs();
    if (r !== 'err') lastPull = Date.now();
    return r;
  } catch { return 'err' } finally { pulling = false }
}
async function autoSync() {
  if (sheetStack.length || document.visibilityState !== 'visible' || !cloud.signedIn() || Date.now() - lastPull < 15000) return;
  const r = await syncNow();
  if (r === 'pulled' && !sheetStack.length) render();
}
const ago = t => { const s = Math.max(0, Math.round((Date.now() - (t || 0)) / 1000)); return s < 45 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString() };
const syncStateLine = () => { const t = cloud.getStatus().lastSync; return t ? `Last synced ${ago(t)}` : 'Not synced yet' };
const conflictText = c => c.del ? `“${c.name}” was deleted on another device. The newer delete was kept.` : `“${c.name}” was changed on another device. The newer change was kept.`;
const bigText = st => st.big.length === 1 ? `“${st.big[0]}” is too large to back up. It stays on this device only.` : `${st.big.length} items are too large to back up. They stay on this device only.`;
const syncNotes = () => {
  const st = cloud.getStatus(), out = [];
  if (st.conflicts.length) out.push(conflictText(st.conflicts[0]) + (st.conflicts.length > 1 ? ` And ${st.conflicts.length - 1} more.` : ''));
  if (st.big.length) out.push(bigText(st));
  return out.join(' ');
};
function syncToast(r) {
  const base = r === 'pulled' ? 'Updated from your other device' : r === 'dirty' ? 'Changes synced' : r === 'same' ? 'Already up to date'
    : r === 'anon' ? (cloud.getError() ? `Couldn’t sync: ${cloud.getError()}` : 'Sign in to sync between devices')
      : r === 'off' ? 'Cloud backup isn’t available' : r === 'err' ? `Couldn’t sync: ${cloud.getError() || 'check your connection'}` : 'Already syncing';
  const extra = r === 'err' || r === 'busy' ? '' : syncNotes();
  return extra ? `${base}. ${extra}` : base;
}
function syncNoticeHtml() {
  if (!cloud.signedIn()) return '';
  const st = cloud.getStatus(); let h = '';
  if (cloud.getError()) h += '<button class="g" id="syncnow" style="width:100%;margin:.2rem 0 .6rem">Retry sync</button>';
  else if (st.conflicts.length) h += `<div class="note" style="color:var(--warn);margin:.3rem 0 .5rem">${st.conflicts.map(c => esc(conflictText(c))).join(' ')}</div><button class="g" id="ackconf" style="width:100%;margin-bottom:.6rem">OK</button>`;
  if (st.big.length) h += `<div class="note" style="color:var(--warn);margin:.3rem 0 .5rem">${esc(bigText(st))}</div>`;
  return h;
}
function installSheet() {
  const mac = /Macintosh/.test(UA) && !IOS, ff = /firefox/i.test(UA), saf = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(UA);
  const S = IOS ? ['Open Prepd in Safari (other iPhone browsers work on iOS 16.4+).', 'Tap the Share button, the square with an arrow.', 'Scroll down and tap “Add to Home Screen”.', 'Tap “Add”, then open Prepd from your Home Screen.']
    : /android/i.test(UA) ? ['Open the browser menu ⋮ (top right).', 'Tap “Install app” or “Add to Home screen”.', 'Tap “Install”.', 'Not listed? Open Prepd in Chrome.']
      : mac && saf ? ['Open the File menu in Safari.', 'Choose “Add to Dock…”.', 'Click “Add”.']
        : ff ? ['Firefox on desktop can’t install web apps.', 'Open Prepd in Chrome or Edge, then use the install icon in the address bar.']
          : ['Look for the install icon at the right of the address bar.', 'Or open the browser menu ⋮ and choose “Install Prepd”.', 'Click “Install”.'];
  const sh = sheet(standalone() ? '<h3>Prepd is installed</h3><div style="color:var(--mute)">You’re already using the app.</div>'
    : DP ? '<h3>Install Prepd</h3><div class="note">Runs full screen, works offline, can send reminders.</div><button id="inst" style="width:100%">Install now</button>'
      : `<h3>Install Prepd</h3><div class="note">Your browser needs a few taps for this.</div>${S.map((t, i) => `<div class="step"><div class="t"><div class="sn">Step ${i + 1}</div><p>${t}</p></div></div>`).join('')}`);
  sh.el.onclick = async e => {
    if (e.target.id !== 'inst' || !DP) return;
    const p = DP; DP = null; sh.close(); p.prompt();
    (await p.userChoice).outcome === 'accepted' && toast('Installing…');
  };
}
const delRecipe = async id => { await db.mealPlans.where('recipeId').equals(id).delete(); await db.recipes.delete(id) };
const confirmDel = async (b, armedLabel = 'Tap again to delete') => { if (b.dataset.armed) return true; const t = b.textContent; b.dataset.armed = 1; b.textContent = armedLabel; setTimeout(() => { delete b.dataset.armed; b.textContent = t }, 3000); return false };
const vt = a => `<div class="seg">${[['day', 'Day'], ['week', 'Week']].map(([k, l]) => `<button data-v="${k}"${k === a ? ' class="on"' : ''}>${l}</button>`).join('')}</div>`;
function setView(v) { if (v === VIEW) return; VIEW = v; try { localStorage.setItem('prepd_view', v) } catch { } render() }
const NDAYS = 15, CEN = 7;
let renderGen = 0;
async function renderWeek(dx = 0) {
  const g = renderGen, wk = monday(sel), days = [...Array(7)].map((_, i) => addDays(wk, i));
  const plans = await db.mealPlans.where('date').between(days[0], days[6], true, true).toArray();
  const recs = await recMap(plans.map(p => p.recipeId)), ps = plans.filter(p => recs.has(p.recipeId));
  if (g !== renderGen) return;
  head(wk === monday(today()) ? 'This week' : fmt(days[0], { day: 'numeric', month: 'short' }) + ' to ' + fmt(days[6], { day: 'numeric', month: 'short' }), `${ps.length} meal${ps.length === 1 ? '' : 's'} planned`);
  m.innerHTML = `<div class="vt">${vt('week')}<div class="wn"><button data-wk="-7" aria-label="Previous week"><span class="chev" aria-hidden="true">‹</span></button><button data-wk="7" aria-label="Next week"><span class="chev" aria-hidden="true">›</span></button></div></div><div id="body">${days.map(d => {
    const dp = ps.filter(p => p.date === d), kc = KITCHEN ? dp.reduce((a, p) => a + kcal(recs.get(p.recipeId), planScale(p, recs.get(p.recipeId))), 0) : 0;
    return `<div class="wd${d === today() ? ' t' : ''}${d === sel ? ' s' : ''}"><button class="wh" data-open="${d}"><b>${fmt(d, { weekday: 'long' })}</b><span>${fmt(d, { day: 'numeric', month: 'short' })}</span>${kc ? `<span class="wk2">${kc.toLocaleString()} kcal</span>` : ''}</button>${SLOTS.map(([k, l, c]) => dp.filter(p => p.slot === k).map(p => `<button class="wm" style="--c:var(${c})" data-meal="${esc(p.id)}"><i></i><span class="nm">${esc(recs.get(p.recipeId).name)}</span>${p.logged ? '<span class="ok">✓</span>' : ''}</button>`).join('')).join('')}<div class="wa">${SLOTS.filter(([k]) => !dp.some(p => p.slot === k)).map(([k, l]) => `<button class="cp" data-addd="${d}|${k}">+ ${l}</button>`).join('')}</div></div>`
  }).join('')}</div>`;
  if (dx) pop($('#body'), dx * 24);
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.v) return setView(d.v);
    if (d.wk) { renderGen++; sel = addDays(sel, +d.wk); return renderWeek(+d.wk > 0 ? 1 : -1) }
    if (d.open) { sel = d.open; return setView('day') }
    if (d.meal) return mealSheet(+d.meal);
    if (d.addd) { const [dt, sl] = d.addd.split('|'); sel = dt; addSheet(sl) }
  };
}
async function renderPlan(dx = 0) {
  if (VIEW === 'week') return renderWeek(dx);
  const g = renderGen, days = [...Array(NDAYS)].map((_, i) => addDays(sel, i - CEN)), t = today(), e3 = addDays(t, 2), inR = d => d >= days[0] && d <= days[NDAYS - 1];
  const [plans, gN, pantry] = await Promise.all([db.mealPlans.where('date').between(days[0], days[NDAYS - 1], true, true).toArray(), db.groceryList.where('checked').equals(0).count(), KITCHEN ? db.pantryItems.toArray() : db.pantryItems.count()]);
  if (g !== renderGen) return;
  const todayRows = inR(t) ? plans.filter(p => p.date === t) : await db.mealPlans.where('date').equals(t).toArray();
  if (g !== renderGen) return;
  const next3 = inR(t) && inR(e3) ? plans.filter(p => p.date >= t && p.date <= e3) : await db.mealPlans.where('date').between(t, e3, true, true).toArray();
  if (g !== renderGen) return;
  const recs = await recMap([...plans, ...todayRows, ...next3].map(p => p.recipeId)), pantryN = KITCHEN ? pantry.length : pantry;
  if (g !== renderGen) return;
  SOONN = KITCHEN ? pantry.filter(i => status(i) !== 'ok').length : 0;
  const dayPlans = plans.filter(p => p.date === sel && recs.has(p.recipeId));
  const total = dayPlans.reduce((a, p) => a + kcal(recs.get(p.recipeId), planScale(p, recs.get(p.recipeId))), 0);
  head(sel === today() ? 'Today' : fmt(sel, { weekday: 'long' }), fmt(sel, { day: 'numeric', month: 'long' }) + (KITCHEN && total ? ` · ${total.toLocaleString()} kcal planned` : ''));
  const t0 = $('#t').textContent, s0 = $('#s').textContent;
  const tp = todayRows.filter(p => recs.has(p.recipeId));
  const kc = a => a.reduce((n, p) => n + kcal(recs.get(p.recipeId), planScale(p, recs.get(p.recipeId))), 0);
  const nudge = habits.nudge({ upcoming3: next3.filter(p => !p.logged && recs.has(p.recipeId)).length, pantryCount: KITCHEN ? pantryN : 0 });
  const hello = helloCard(tp, gN, KITCHEN ? kc(tp.filter(p => p.logged)) : 0, KITCHEN ? kc(tp) : 0, nudge, KITCHEN && habits.checkinDue(pantryN));
  m.innerHTML = hello + `<div class="vt">${vt('day')}</div><div class="wk" style="position:relative;overflow:hidden;padding:.35rem 0 .9rem;margin:.05rem -.2rem .1rem;-webkit-mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent);mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)" aria-label="Days. Swipe to change day."><div class="trk" style="display:flex;flex:none;width:100%;margin-inline-start:-57.1429%">${days.map((d, k) => `<button class="d ${d === sel ? 'sel' : ''} ${d === today() ? 't' : ''}" data-d="${d}" data-k="${k - CEN}" style="flex:0 0 14.2857%"><span>${fmt(d, { weekday: 'short' })}</span><b>${+d.slice(8)}</b><i class="${plans.some(p => p.date === d) ? 'on' : ''}"></i></button>`).join('')}</div></div><div id="body">${SLOTS.map(([k, l, c, ico]) => {
    const ps = dayPlans.filter(x => x.slot === k);
    return ps.map(p => {
      const r = recs.get(p.recipeId);
      return `<button class="slot" style="--c:var(${c})" data-meal="${esc(p.id)}"><span class="em">${ic(ico, 24)}</span><div class="t"><div class="l">${l}</div><div class="nm">${esc(r.name)}</div>${KITCHEN && kcal(r, planScale(p, r)) > 0 ? `<div class="l">${kcal(r, planScale(p, r))} kcal</div>` : ''}</div>${p.logged ? `<span class="ok">✓ ${KITCHEN ? 'Eaten' : 'Done'}</span>` : ''}</button>`
    }).join('') +
      (ps.length ? `<button class="more" style="--c:var(${c})" data-add="${k}">+ Add another ${l.toLowerCase()}</button>`
        : `<button class="slot e" style="--c:var(${c})" data-add="${k}"><span class="em">${ic(ico, 24)}</span><div class="t"><div class="nm">${l}</div></div><span class="plus">+</span></button>`)
  }).join('')}</div>`;
  if (dx) pop($('#body'), dx * 24);
  const strip = $('.wk'), iw = () => $('.d')?.offsetWidth || 40;
  swipeStrip(strip, (n, st) => { renderGen++; CARRY = st; sel = addDays(sel, n); renderPlan(n > 0 ? 1 : -1) }, CARRY, i => {
    if (i === CEN) head(t0, s0); else { const d = days[i]; head(d === today() ? 'Today' : fmt(d, { weekday: 'long' }), fmt(d, { day: 'numeric', month: 'long' })) }
  }); CARRY = null;
  strip.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); renderGen++; const n = (e.key === 'ArrowRight' ? 1 : -1) * dirSign(); CARRY = { off: n * iw(), amt: 0, v: 0, px: 0 }; sel = addDays(sel, n); renderPlan(n) } };
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.v) setView(d.v);
    else if (d.go) { tab = d.go; scrollTo(0, 0); m.classList.add('stagger'); setTimeout(() => m.classList.remove('stagger'), 600); render() }
    else if (d.chipadd) { sel = today(); addSheet(d.chipadd) }
    else if (d.rcp) recipesSheet()
    else if (d.cooknow) cookNowSheet()
    else if (d.acct) authSheet('signup', { done: () => render() })
    else if (d.ck) checkinSheet()
    else if (d.dismiss) { await habits.dismissNudge(); render() }
    else if (d.d) { const k = +d.k; if (k) { CARRY = { off: k * iw(), amt: 0, v: 0, px: 0 }; sel = d.d; renderGen++; renderPlan(k > 0 ? 1 : -1) } }
    else if (d.add) addSheet(d.add); else if (d.meal) mealSheet(+d.meal)
  };
}
let syncBusy = false, syncAgain = false;
async function syncSoon() {
  if (!KITCHEN) return null;
  if (syncBusy) { syncAgain = true; return null }
  syncBusy = true; let last = null;
  try {
    do {
      syncAgain = false;
      last = await checkUpcomingMenuShortages(168, { addToGrocery: true }); let changed = last.changed;
      if (await resolveUnits()) { last = await checkUpcomingMenuShortages(168, { addToGrocery: true }); changed = changed || last.changed }
      last.changed = changed;
      if (changed && !sheetStack.length) render();
    } while (syncAgain);
  } catch (e) { console.warn('sync', e) } finally { syncBusy = false }
  return last;
}
async function plan(slot, recipeId, portions = 1) {
  if (diet.active()) { const r = await db.recipes.get(recipeId), v = diet.scan([r?.name || '', ...(r?.ingredients || []).map(i => i.name)]); if (v.length) { const nm = [...new Set(v.map(x => x.line))].slice(0, 3).join(', '); if (diet.strict()) return toast(`Not added. Doesn’t fit your diet: ${nm}`); toast(`Heads up: ${nm} doesn’t fit your diet`) } }
  await db.mealPlans.add({ date: sel, slot, recipeId, portions, logged: 0 });
  habits.record('plan').catch(() => { });
  render();
  syncSoon().then(r => { if (r && r.changed && r.length) toast(`${r.length} item${r.length > 1 ? 's' : ''} added to your grocery list`) });
}
const cuisines = async () => { const v = (await db.appSettings.get('cuisines'))?.value; return Array.isArray(v) ? v : CUIS.map(c => c[0]) };
async function pickMeal(slot, say) {
  const cu = await cuisines(), n = diet.active() ? (diet.strict() ? 12 : 8) : 1; let best = null;
  for (let i = 0; i < n; i++) {
    let f;
    try { f = await randomMeal(slot, cu) } catch (x) { if (!best) throw x; break }
    const bad = diet.scan(f.lines);
    const titleBad = f.title ? diet.check(f.title) : null;
    if (titleBad && !bad.length) bad.push({ line: f.title, ...titleBad, title: true });
    if (!bad.length) return { f, bad };
    if (!best || bad.length < best.bad.length) best = { f, bad };
    say && say(`Finding a meal that fits your diet… (${i + 1}/${n})`);
  }
  if (!best || diet.strict()) throw new Error('Couldn’t find a recipe that fits your diet. Try again.');
  return best;
}
async function surprise(slot, b, sh) {
  const body = sh.q('.sb'), html = body.innerHTML, click = sh.el.onclick, lab = b.textContent, er = sh.q('#er');
  er.textContent = ''; busy(b, 1, 'Finding a meal…');
  let f, bad;
  try { ({ f, bad } = await pickMeal(slot, t => busy(b, 1, t))) } catch (x) { er.textContent = x.message; busy(b, 0, lab); return }
  const draw = () => {
    const ingsBad = bad.filter(v => !v.title), by = new Map(ingsBad.map(v => [v.line, v]));
    body.innerHTML = `<h3>${esc(f.title)}</h3><div class="note">${(l => l ? `From ${l} · ` : '')(link(f.url))}${f.lines.length} ingredients · ${f.steps.length} steps</div>${ingsBad.length ? `<div class="sus" style="margin:.2rem 0 .6rem">${ingsBad.length} ingredient${ingsBad.length > 1 ? 's don’t' : ' doesn’t'} fit your diet. Adding the meal swaps them or leaves them out.</div>` : ''}${bad.some(v => v.title) ? '<div class="sus" style="margin:.2rem 0 .6rem">The recipe name mentions something that doesn’t fit your diet. Check before adding.</div>' : ''}<ul style="margin:.2rem 0 .9rem;padding-inline-start:1.2rem;line-height:1.5">${f.lines.map(x => { const v = by.get(x); return `<li>${esc(x)}${v ? `<div class="sus" style="margin:0">${esc(v.why)}${v.alts.length ? `. Swap: ${v.alts.map(esc).join(', ')}` : '. No direct swap, left out'}</div>` : ''}</li>` }).join('')}</ul><div class="err" id="er"></div><button id="yes" style="width:100%">${bad.length ? 'Add with swaps' : 'Add it'}</button><button class="g" id="again" style="width:100%;margin-top:.5rem">Show me another</button><button class="r" id="bk" style="width:100%">Back</button>`;
  };
  draw();
  sh.el.onclick = async e => {
    const x = e.target.closest('button'); if (!x) return; const er2 = sh.q('#er');
    if (x.id === 'bk') { body.innerHTML = html; sh.el.onclick = click; return }
    if (x.id === 'again') { busy(x, 1, 'Finding another…'); try { ({ f, bad } = await pickMeal(slot, t => busy(x, 1, t))); draw() } catch (y) { er2.textContent = y.message; busy(x, 0, 'Show me another') } return }
    if (x.id === 'yes') {
      busy(x, 1, 'Adding…');
      try {
        await loadEngine();
        const by = new Map(bad.filter(v => !v.title).map(v => [v.line, v])), items = []; let sw = 0, rm = 0;
        for (const line of f.lines) {
          let its; try { its = await parseIngredients(line) } catch { continue }
          const v = by.get(line);
          if (v) { if (v.alts.length) { its = its.map(i => ({ ...i, ...reprice(i, v.alts[0]), suspect: false })); sw++ } else { its = []; rm++ } }
          items.push(...its);
        }
        if (!items.length) throw new Error('Couldn’t read that recipe. Try another.');
        const ingredients = items.map(({ orig, suspect, learned, unknown, alts, review, diet: _d, ...i }) => ({ ...i, name: clean(i.name), qty: clampQty(i.qty), unit: okUnit(String(i.unit || '')) })).filter(i => i.name);
        const id = await db.recipes.add({ name: clean(f.title), text: ingredients.map(i => `${q1(i.qty)} ${i.unit} ${i.name}`).join('\n'), ingredients, sourceUrl: safeUrl(f.url), servings: Math.max(1, Math.min(100, Math.round(+f.yield) || 1)), steps: (Array.isArray(f.steps) ? f.steps : []).map(s => cleanText(s, 1000)), surprise: true });
        if (sw || rm) toast(`${sw} swapped, ${rm} left out`);
        sh.close(); plan(slot, id, 1);
      } catch (y) { er2.textContent = y.message || 'Couldn’t add that. Try another.'; busy(x, 0, bad.length ? 'Add with swaps' : 'Add it') }
    }
  };
}
async function basicAddSheet(slot) {
  const label = SLOTS.find(s => s[0] === slot)[1].toLowerCase();
  const [rs, ps] = await Promise.all([db.recipes.toArray(), db.mealPlans.toArray()]);
  const cnt = new Map(), by = new Map();
  for (const p of ps) cnt.set(p.recipeId, (cnt.get(p.recipeId) || 0) + 1);
  for (const r of rs) { const k = String(r.name || '').trim().toLowerCase(); if (!k || MH.has(k)) continue; const n = cnt.get(r.id) || 0, e = by.get(k); if (e) e.n += n; else by.set(k, { name: r.name.trim(), n, k }) }
  const pool = [...by.values()].sort((a, b) => b.n - a.n);
  const sug = q => { q = q.trim().toLowerCase(); return (q ? pool.filter(x => x.k.includes(q) && x.k !== q).sort((a, b) => (b.k.startsWith(q) - a.k.startsWith(q)) || b.n - a.n) : pool).slice(0, 6) };
  const sh = sheet(`<h3>Add ${label}</h3><input id="nm" placeholder="What are you having?" autocomplete="off" maxlength="80"><div class="sg" id="sg"></div><div class="err" id="er"></div><button id="go" style="width:100%">Add</button><button class="g" id="sur" style="width:100%;margin-top:.5rem">Surprise me</button>`);
  const drawSg = () => { const l = sug(sh.q('#nm').value); sh.q('#sg').innerHTML = l.length ? l.map(x => `<button class="sgr" data-pick="${esc(x.name)}"><b>${esc(x.name)}</b><span>${x.n ? `planned ${x.n}×` : 'saved'}</span></button>`).join('') : '' };
  drawSg();
  holdMenu(sh.el, '.sgr', 'Remove suggestion', c => { MH.add(lk(c.dataset.pick)); saveSet('mealHide', [...MH]); pool.splice(0, pool.length, ...pool.filter(x => !MH.has(x.k))); drawSg() });
  sh.el.oninput = e => { if (e.target.id === 'nm' && sh.q('#sg')) drawSg() };
  sh.el.onkeydown = e => { if (e.key === 'Enter') sh.q('#go')?.click() };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pick) { const i = sh.q('#nm'); i.value = b.dataset.pick; drawSg(); i.focus(); return }
    if (b.id === 'sur') return surprise(slot, b, sh);
    if (b.id !== 'go') return;
    const name = clean(sh.q('#nm').value); if (!name) return sh.q('#er').textContent = 'Give your meal a name.';
    if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;
    try {
      const same = rs.find(r => r.name.trim().toLowerCase() === name.toLowerCase());
      const id = same ? same.id : await db.recipes.add({ name, ingredients: [], servings: 1, basic: true, steps: [] });
      sh.close(); plan(slot, id, 1);
    } catch (x) { delete b.dataset.busy; b.disabled = false; sh.q('#er').textContent = x.message || 'Couldn’t add that meal.' }
  };
}
async function basicMealSheet(id) {
  const p = await db.mealPlans.get(id), r = p && await db.recipes.get(p.recipeId); if (!r) return;
  const st = r.surprise ? (r.steps || []) : [], has = r.surprise && ((r.ingredients || []).length || st.length);
  const sh = sheet(`<h3>Edit meal</h3><input id="nm" aria-label="Meal name" value="${esc(r.name)}" maxlength="80"><div class="err" id="er"></div>${has ? '<button class="g" id="cook" style="width:100%;margin-bottom:.6rem">Open recipe</button>' : ''}<div class="f"><button id="sv">Save</button>${p.logged ? '' : '<button class="g" id="eat">Mark done</button>'}</div><button class="r" id="rm" style="width:100%;margin-top:.4rem">Remove from plan</button>`);
  sh.el.onkeydown = e => { if (e.key === 'Enter') sh.q('#sv').click() };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cook') return stepsSheet(r, st, p);
    if (b.id === 'rm') { await db.mealPlans.delete(id); sh.close(); render() }
    if (b.id === 'eat') { await db.mealPlans.update(id, { logged: 1 }); burst(b); sh.close(); toast('Done'); render(); setTimeout(maybeSavePrompt, 450) }
    if (b.id === 'sv') { const name = clean(sh.q('#nm').value); if (!name) return sh.q('#er').textContent = 'Give your meal a name.'; await db.recipes.update(r.id, { name }); sh.close(); render() }
  };
}
function basicGrocerySheet() {
  const sh = sheet(`<h3>Add to list</h3><input id="nm" placeholder="What do you need?" autocomplete="off" maxlength="80"><div class="sg chips" id="sg"></div><input id="nt" placeholder="Amount (optional), e.g. 2 packs" aria-label="Amount (optional)" autocomplete="off" maxlength="60"><div class="err" id="er"></div><button id="sv" style="width:100%">Add</button>`);
  const ga = gAuto(sh);
  sh.el.oninput = e => { if (e.target.id === 'nm') ga.draw() };
  sh.el.onkeydown = e => { if (e.key === 'Enter') sh.q('#sv').click() };
  sh.el.onclick = async e => {
    const gp = e.target.closest('[data-gp]');
    if (gp) { if (ga.tap(gp.dataset.gp)) return; const x = GH.find(y => lk(y.name) === lk(gp.dataset.gp)); if (x) { sh.q('#nm').value = x.name; if (x.note) sh.q('#nt').value = x.note; ga.draw() } return }
    if (e.target.id !== 'sv') return;
    const name = clean(sh.q('#nm').value), note = clean(sh.q('#nt').value, 60);
    if (!name) return sh.q('#er').textContent = 'What do you need?';
    const btn = e.target.closest('#sv'); if (btn.dataset.busy) return; btn.dataset.busy = '1'; btn.disabled = true;
    try {
      await db.groceryList.add({ name, note, qty: 1, unit: 'pcs', checked: 0, food: false, basic: true, listId: ACTIVE }); ghAdd(name, 1, 'pcs', note); sh.close(); render();
    } catch (x) { delete btn.dataset.busy; btn.disabled = false; sh.q('#er').textContent = x.message || 'Couldn’t add that item.' }
  };
}
async function addSheet(slot, pre, mid) {
  firstUse('add', 650);
  if (!KITCHEN) return basicAddSheet(slot);
  const label = SLOTS.find(s => s[0] === slot)[1].toLowerCase(), saved = await db.recipes.toArray();
  const FIND = 'Find recipe online';
  const sh = sheet(`<h3>Add ${label}</h3><input id="nm" value="${esc(pre || '')}" placeholder="Meal name, e.g. Paneer butter masala" autocomplete="off" maxlength="80"><button class="g" id="find" style="width:100%;margin-bottom:.5rem">${FIND}</button><button class="g" id="sur" style="width:100%;margin-bottom:.8rem">Surprise me</button><textarea id="tx" maxlength="5000" placeholder="Or paste ingredients, one per line&#10;2 eggs&#10;a splash of milk"></textarea><details class="fold" style="margin:.2rem 0 .8rem"><summary>Steps <span class="s" style="font-weight:500">optional</span></summary><textarea id="stx" maxlength="5000" placeholder="One step per line, e.g.&#10;Heat oil and add cumin.&#10;Simmer for 10 minutes." style="min-height:7rem"></textarea></details><div class="f" style="align-items:center"><span>This dish serves</span><input id="sr" type="number" min="1" step="1" value="1" aria-label="This dish serves" style="margin:0"></div><div class="f" style="align-items:center;margin:.5rem 0 .8rem"><span>My portions</span><input id="pp" type="number" min="0.5" step="0.5" value="1" aria-label="My portions" style="margin:0"></div><div class="err" id="er"></div><button id="go" style="width:100%">Add meal</button>${saved.length ? `<h4>Saved meals</h4>${saved.map(r => `<div class="row" data-row="${esc(r.id)}"><button class="r" data-r="${esc(r.id)}" style="flex:1;text-align:start;color:var(--ink);padding:0"><b>${esc(r.name)}</b><div class="s">${kcal(r)} kcal · tap to add</div></button><button class="r" data-del="${esc(r.id)}" style="padding:.4rem .6rem">Delete</button></div>`).join('')}` : ''}`);
  const body = sh.q('.sb'), mainHTML = body.innerHTML; let rv, stash = {}; if (pre) setTimeout(() => sh.q('#find').click(), 0);
  const flag = it => { it.diet = diet.check(it.display || it.name, { uncertain: !!(it.unknown || it.review) }); return it };
  const draw = () => { body.innerHTML = `<h3>Check ingredients</h3><div class="note">From ${link(rv.url) || 'online'} · whole recipe${rv.steps?.length ? ` · ${rv.steps.length} steps found` : ''}. Fix anything that looks off. Prepd learns from your fixes.</div><input id="nm" aria-label="Meal name" value="${esc(rv.name)}" maxlength="80"><div class="f" style="align-items:center"><span>This dish serves</span><input id="yd" type="number" min="1" step="1" value="${esc(rv.yield)}" aria-label="This dish serves" style="margin:0"></div><div class="f" style="align-items:center;margin:.5rem 0 .8rem"><span>My portions</span><input id="mk" type="number" min="0.25" step="0.25" value="${esc(rv.making)}" aria-label="My portions" style="margin:0"></div>${rv.items.map((i, k) => `<div class="row rvr"><div class="t"><input class="ni${i.suspect ? ' warnb' : ''}" data-k="${k}" value="${esc(i.name)}" maxlength="80" aria-label="Ingredient name">${i.unknown ? '<div class="sus">Not recognised, so calories aren’t counted. Check the name.</div>' : i.suspect ? '<div class="sus">This might be wrong. Check the name.</div>' : ''}${i.alts?.length && (i.suspect || i.unknown) ? `<div class="alts">${i.alts.map(a => `<button class="cp" data-alt="${k}|${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}${i.diet ? `<div class="sus">Doesn’t fit your diet: ${esc(i.diet.why)}.${i.diet.alts.length ? ' Swap with:' : ' No direct swap. Remove it or edit the name.'}</div>${i.diet.alts.length ? `<div class="alts">${i.diet.alts.map(a => `<button class="cp" data-alt="${k}|${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}` : ''}<div class="s" style="margin-bottom:.4rem">${esc(i.display || '')}</div><div class="f"><input class="qi" data-k="${k}" type="number" step="any" inputmode="decimal" value="${q1(i.qty)}" aria-label="Amount">${unitSel('', okUnit(i.unit), `class="ui" data-k="${k}" aria-label="Unit"`)}</div></div><button class="r" data-rm="${k}" aria-label="Remove">✕</button></div>`).join('')}<div class="err" id="er"></div><button id="ok" style="width:100%">Add meal</button><button class="g" id="back" style="width:100%;margin-top:.5rem">Back</button>` };
  sh.el.oninput = e => { if (rv && e.target.id === 'nm') rv.name = e.target.value };
  sh.el.onchange = e => {
    if (!rv) return; const t = e.target;
    if (t.id === 'mk') rv.making = Math.max(.25, +t.value || 1);
    if (t.id === 'yd') rv.yield = Math.max(1, Math.round(+t.value) || 1);
    if (t.classList.contains('qi')) rv.items[+t.dataset.k].qty = Math.max(0, +t.value || 0);
    if (t.classList.contains('ui')) rv.items[+t.dataset.k].unit = t.value;
    if (t.classList.contains('ni')) { const it = rv.items[+t.dataset.k], had = !!it.diet; it.name = clean(t.value, 80) || it.name; t.value = it.name; it.suspect = false; it.diet = diet.check(it.name, { uncertain: !!(it.unknown || it.review) }); t.classList.remove('warnb'); t.parentElement.querySelector('.sus')?.remove(); if (had || it.diet) draw() }
  };
  const finish = async (name, text, ingredients, sourceUrl, servings = 1, portions = 1, steps = []) => {
    sourceUrl = safeUrl(sourceUrl); ingredients = ingredients.map(({ orig, suspect, learned, unknown, alts, review, diet: _d, ...i }) => ({ ...i, name: clean(i.name), qty: clampQty(i.qty), unit: okUnit(String(i.unit || '')) })).filter(i => i.name); servings = Math.max(1, Math.min(100, Math.round(+servings) || 1)); const id = await db.recipes.add({ name, text, ingredients, sourceUrl, servings, steps: normSteps(steps) });
    learn(ingredients); sh.close(); plan(slot, id, portions)
  };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const er = sh.q('#er');
    if (b.id === 'sur') return surprise(slot, b, sh);
    if (b.dataset.r) { const pp = Math.max(.25, +sh.q('#pp')?.value || 1); sh.close(); plan(slot, +b.dataset.r, pp) }
    if (b.dataset.del && await confirmDel(b)) { await delRecipe(+b.dataset.del); sh.q(`[data-row="${b.dataset.del}"]`).remove(); render() }
    if (b.id === 'find') {
      const name = clean(sh.q('#nm').value); er.textContent = '';
      if (!name) return sh.q('#nm').focus(), er.textContent = 'Type the meal name first.';
      const customSources = CSRC || (CSRC = (await db.appSettings.get('customSources'))?.value || []);
      const useId = !!mid && name === pre, site = () => findRecipe(name, t => busy(b, 1, t), customSources).then(f => ({ f }), e => ({ e }));
      try {
        const web = useId ? mealById(mid).then(f => ({ f }), e => ({ e })) : site();
        {
          let w = await web; if (w.e && useId) w = await site(); if (w.e) throw w.e; const f = w.f; busy(b, 1, 'Checking ingredients…');
          const items = await parseIngredients(f.lines.join('\n'));
          stash = { nm: name, tx: sh.q('#tx').value, stx: sh.q('#stx').value, sr: sh.q('#sr').value, pp: sh.q('#pp').value }; rv = { name, url: f.url, yield: f.yield, making: 1, removed: [], steps: f.steps || [], items: items.map(i => flag({ ...i, orig: { name: i.name, qty: i.qty, unit: i.unit } })) }; draw()
        }
      }
      catch (x) { er.textContent = x.message + ' Paste the ingredients below instead.'; busy(b, 0, FIND) }
    }
    if (b.id === 'back') { body.innerHTML = mainHTML; sh.q('#nm').value = rv.name; sh.q('#tx').value = stash.tx || ''; sh.q('#stx').value = stash.stx || ''; sh.q('#sr').value = stash.sr || '1'; sh.q('#pp').value = stash.pp || '1'; rv = null }
    if (b.dataset.alt) { const [k, nm] = [+b.dataset.alt.split('|')[0], b.dataset.alt.split('|').slice(1).join('|')], it = rv.items[k]; Object.assign(it, reprice(it, nm), { suspect: false, unknown: false, alts: [], diet: null }); it.diet = diet.check(nm, { uncertain: false }); draw(); return }
    if (b.dataset.rm) { rv.removed.push(...rv.items.splice(+b.dataset.rm, 1)); draw() }
    if (b.id === 'ok') {
      const items = rv.items.map(i => ({ ...i })).filter(i => i.qty > 0);
      const name = clean(rv.name); if (!name) return er.textContent = 'Give your meal a name.';
      if (!items.length) return er.textContent = 'Keep at least one ingredient.';
      if (diet.strict() && items.some(i => i.diet)) return er.textContent = 'Swap or remove the flagged ingredients first, or turn off strict mode in Settings.';
      if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;
      try {
        await learnCorr(items, rv.removed || []);
        await finish(name, items.map(i => `${q1(i.qty)} ${i.unit} ${i.name}`).join('\n'), items.map(({ orig, ...i }) => i), rv.url, rv.yield, rv.making, (rv.steps || []).map(s => cleanText(s, 1000)));
      } catch (x) { delete b.dataset.busy; b.disabled = false; const e2 = sh.q('#er'); if (e2) e2.textContent = x.message || 'Couldn’t save that meal.' }
    }
    if (b.id === 'go') {
      const name = clean(sh.q('#nm').value), text = cleanText(sh.q('#tx').value); er.textContent = '';
      if (!name) return sh.q('#nm').focus(), er.textContent = 'Give your meal a name.';
      if (!text) return sh.q('#tx').focus(), er.textContent = 'Paste ingredients, or tap Find recipe online.';
      busy(b, 1, 'Reading ingredients…');
      const serves = Math.max(1, Math.round(+sh.q('#sr').value) || 1), portions = Math.max(.25, +sh.q('#pp').value || 1);
      try {
        const parsed = await parseIngredients(text);
        if (diet.active()) {
          const fl = parsed.filter(i => diet.check(i.display || i.name, { uncertain: !!(i.unknown || i.review) }));
          if (fl.length) {
            const nm = [...new Set(fl.map(i => i.name))].slice(0, 4).join(', ');
            if (diet.strict()) throw new Error(`Doesn’t fit your diet: ${nm}. Remove or swap them, or turn off strict mode in Settings.`);
            toast(`Heads up: ${nm} doesn’t fit your diet`);
          }
        }
        await finish(name, text, parsed, '', serves, portions, splitSteps(cleanText(sh.q('#stx')?.value || '')));
      } catch (x) { er.textContent = x.message; busy(b, 0, 'Add meal') }
    }
  };
}
async function checkinSheet() {
  if (!KITCHEN) return;
  const items = (await db.pantryItems.toArray()).sort((a, b) => a.name.localeCompare(b.name));
  if (!items.length) return toast('Your pantry is empty. Add a few items first.');
  firstUse('checkin', 650);
  const by = new Map(items.map(i => [i.id, i])); let pending = items.length, changed = 0, fin = 0;
  const sh = sheet(`<h3>Pantry check</h3><div class="note">Mark each item. Skipped ones stay as they are.</div>${items.map(i => `<div class="row ck" data-id="${esc(i.id)}">${badge(i.name)}<div class="t"><b>${esc(i.name)}</b><div class="s">${esc(amt(i))}</div></div><div class="seg"><button data-s="ok">Fine</button><button data-s="low">Low</button><button data-s="out">Out</button></div></div>`).join('')}<button id="ckdone" style="width:100%;margin-top:.4rem">Done</button>`);
  const finish = async () => { if (fin) return; fin = 1; await habits.markCheckin(); sh.close(); toast(changed ? `Pantry updated, ${changed} change${changed > 1 ? 's' : ''}` : 'Check done'); render(); syncSoon(); setTimeout(maybeSavePrompt, 450) };
  const slide = r => {
    r.style.pointerEvents = 'none'; r.classList.add('gone');
    setTimeout(() => {
      const h = r.offsetHeight; r.style.overflow = 'hidden';
      const a = r.animate([{ height: h + 'px' }, { height: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px' }], { duration: reduce ? 0 : 200, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
      a.onfinish = () => { r.remove(); if (!--pending) finish() };
    }, reduce ? 0 : 200);
  };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ckdone') return finish();
    const r = b.closest('.ck'); if (!r || !b.dataset.s || r.dataset.busy) return;
    r.dataset.busy = 1; b.classList.add('on');
    const id = +r.dataset.id, i = by.get(id), s = b.dataset.s;
    if (s === 'out') { await db.pantryItems.delete(id); changed++ }
    else if (s === 'low') { const cap = Math.max(i.capacity || 0, i.qty); await db.pantryItems.update(id, { capacity: cap, qty: Math.round(Math.min(i.qty, cap * .15) * 100) / 100 }); changed++ }
    slide(r); if (s !== 'ok') render();
  };
}
function planPick(r, por) {
  const h = new Date().getHours(); let slot = ['breakfast', 'lunch', 'dinner'][h < 11 ? 0 : h < 16 ? 1 : 2];
  const sh = sheet(`<h3>Add to meal plan</h3><div class="note">${esc(r.name)}</div><input id="pd" type="date" aria-label="Date" value="${sel}"><div class="seg w" id="ps" style="margin-bottom:.6rem">${SLOTS.map(([k, l]) => `<button data-sl="${k}"${k === slot ? ' class="on"' : ''}>${l}</button>`).join('')}</div><div class="f" style="align-items:center;margin-bottom:.8rem"><span>My portions</span><input id="pp" type="number" min="0.25" step="0.25" value="${q1(por)}" aria-label="My portions" style="margin:0"></div><div class="err" id="er"></div><button id="go" style="width:100%">Add to plan</button>`);
  sh.el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sl) { slot = b.dataset.sl; sh.el.querySelectorAll('#ps button').forEach(x => x.classList.toggle('on', x === b)); return }
    if (b.id === 'go') {
      const d = sh.q('#pd').value; if (!d) return sh.q('#er').textContent = 'Pick a date.';
      if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;
      sel = d; tab = 'plan'; const pp = Math.max(.25, +sh.q('#pp').value || 1);[...sheetStack].forEach(s => s.close()); plan(slot, r.id, pp)
    }
  };
}
async function recipesSheet() {
  const st = r => r.steps?.length ? r.steps : (r.instructions || []);
  const rs = (await db.recipes.toArray()).filter(r => (r.ingredients || []).length || st(r).length).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const row = r => `<button class="row" data-rv="${esc(r.id)}"><div class="t"><b>${esc(r.name)}</b><div class="s">${(r.ingredients || []).length} ingredients · ${st(r).length} steps</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`;
  const sh = sheet(`<h3>Recipes</h3>${rs.length ? `<input id="rq" placeholder="Search recipes" autocomplete="off" maxlength="80"><div id="rl">${rs.map(row).join('')}</div>` : empty('list', 'No recipes yet', 'Meals with ingredients or steps show up here.')}`);
  sh.el.oninput = e => { if (e.target.id !== 'rq') return; const q = lk(e.target.value); sh.q('#rl').innerHTML = rs.filter(r => lk(r.name).includes(q)).map(row).join('') };
  sh.el.onclick = e => { const b = e.target.closest('[data-rv]'); if (!b) return; const r = rs.find(x => x.id === +b.dataset.rv); if (r) stepsSheet(r, st(r)) };
}
async function stepsSheet(r, steps0, p) {
  firstUse('steps', 650);
  const ings = (Array.isArray(r.ingredients) ? r.ingredients : []).map(i => ({ ...i, unit: okUnit(String(i?.unit || '')), qty: clampQty(i?.qty) })), key = (i, k) => `${safeId(r.id) || r.id}:${i}:${k}`, sv0 = Math.max(1, Math.min(1000, +r.servings || 1)), srcU = r.sourceUrl || r.source_url;
  let mk = p ? (p.portions ?? (p.scale || 1) * sv0) : sv0, name = r.name, steps = steps0, inames = ings.map(i => i.name), wait = false;
  const src = [r.name, ...steps0, ...inames];
  const apply = T => { name = T[0]; steps = T.slice(1, 1 + steps0.length); inames = T.slice(1 + steps0.length) };
  if (curLang() !== 'en') { const c = trCached(src); if (c) apply(c); else wait = true }
  const sk = (n, h) => Array.from({ length: n }, () => `<div class="sk" style="height:${h}rem"></div>`).join('');
  const igs = () => ings.map((i, k) => `<div class="ig"><span>${esc(inames[k])}</span><b>${q1(i.qty * mk / sv0)} ${esc(okUnit(i.unit))}</b></div>`).join('');
  const html = () => {
    const secs = steps0.reduce((a, t) => a + detectTimers(t).reduce((x, d) => x + d.seconds, 0) + 120, 0), mins = steps0.length ? Math.max(5, Math.round(secs / 300) * 5) : 0, kc = ings.length ? Math.round(kcal(r) / sv0) : 0;
    return `${wait ? '<div class="sk" style="height:1.7rem;width:65%;margin-bottom:.9rem"></div>' : `<h3>${esc(name)}</h3>`}<div class="rm">${mins ? `<div><b>~${mins} min</b><span>Time</span></div>` : ''}<div><b>${sv0}</b><span>Serves</span></div>${kc ? `<div><b>${kc}</b><span>kcal each</span></div>` : ''}</div><div class="rs"><span>Portions</span><div class="stp"><button class="g" data-sc="-1" aria-label="Fewer portions">−</button><b id="mk">${q1(mk)}</b><button class="g" data-sc="1" aria-label="More portions">+</button></div></div>${ings.length ? `<h4>Ingredients</h4>${wait ? sk(Math.min(ings.length, 6), 2.6) : `<div class="ing" id="ig">${igs()}</div>`}` : ''}${steps.length ? `<h4>Steps</h4>${wait ? sk(Math.min(steps.length, 5), 5.2) : `<button class="g" id="ltm" style="width:100%;margin-bottom:.7rem">Low-touch cook mode</button>` + steps.map((t, i) => `<div class="step"><button class="chk" data-done="${i}" aria-label="Mark step ${i + 1} done"></button><div class="t"><div class="sn">Step ${i + 1}</div><p>${esc(t)}</p>${detectTimers(steps0[i]).map((d, k) => `<button class="tm" data-tk="${esc(key(i, k))}" data-secs="${d.seconds}" data-lab="${esc(d.label)}">${ic('clock', 14, 'bi')}${esc(d.label)}</button>`).join('')}</div></div>`).join('')}` : ''}<button id="rpl" style="width:100%;margin-top:.4rem">Add to meal plan</button><button class="g" id="cl" style="width:100%;margin-top:.5rem">Done</button><div style="height:5rem"></div>`;
  };
  const pc = { id: r.id, name, steps, orig: steps0, ings: ings.map((i, k) => ({ ...i, name: inames[k] })), sv0, mk: () => mk };
  let off = () => {};
  const sh = sheet(html(), () => off());
  const upd = () => {
    if (!document.body.contains(sh.el)) { off(); return }
    sh.el.querySelectorAll('.tm').forEach(b => {
      const t = timers.find(b.dataset.tk); b.classList.toggle('run', !!t);
      b.innerHTML = ic('clock', 14, 'bi') + esc(t ? `${b.dataset.lab.split(' · ')[0]} · ${fmtTime(timers.left(t))}` : b.dataset.lab)
    })
  };
  off = timers.onTick(upd); upd();
  const redraw = () => {
    if (!document.body.contains(sh.el)) return;
    pc.name = name; pc.steps = steps; pc.ings = ings.map((i, k) => ({ ...i, name: inames[k] }));
    sh.q('.sb').innerHTML = html(); upd();
  };
  if (!engine()) loadEngine().then(redraw).catch(() => { });
  if (wait) Promise.race([trList(src), sleep(25000).then(() => null)]).then(T => { wait = false; if (T) apply(T); redraw() }).catch(() => { wait = false; redraw() });
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cl') return sh.close();
    if (b.id === 'rpl') return planPick(r, mk);
    if (b.id === 'ltm') return lowTouchMode(name, steps, steps0, key);
    if (b.dataset.sc) { mk = Math.max(.5, mk + (+b.dataset.sc) * .5); sh.q('#mk').textContent = q1(mk); const g = sh.q('#ig'); if (g) g.innerHTML = igs(); return }
    if (b.dataset.done !== undefined) { const on = b.closest('.step').classList.toggle('done'); b.classList.toggle('on', on); b.textContent = on ? '✓' : '' }
    if (b.dataset.tk) {
      if (timers.find(b.dataset.tk)) timers.stop(b.dataset.tk);
      else {
        timers.start(b.dataset.tk, `${name} · ${b.dataset.lab.split(' · ')[0]}`, +b.dataset.secs); toast('Timer started');
      }
    }
  };
}
function lowTouchMode(name, steps, steps0, key) {
  let i = 0, wake = null;
  try { navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => { }) } catch { }
  const html = () => {
    const t = steps[i] || '', ds = detectTimers(steps0[i] || '');
    return `<h3>${esc(name)}</h3><div class="note">Step ${i + 1} of ${steps.length} · Low-touch mode</div><p style="font-size:1.35rem;line-height:1.5;margin:1rem 0">${esc(t)}</p>${ds.map((d, k) => `<button class="tm" data-tk="${esc(key(i, k))}" data-secs="${d.seconds}" data-lab="${esc(d.label)}" style="padding:.8rem 1rem;font-size:1rem;margin:.25rem .25rem .6rem 0">${ic('clock', 16, 'bi')}${esc(d.label)}</button>`).join('')}<div class="f" style="margin-top:1.2rem"><button class="g" id="ltp" style="padding:1rem;font-size:1.05rem"${i === 0 ? ' disabled' : ''}><span class="chev" aria-hidden="true">‹</span> Prev</button>${i < steps.length - 1 ? '<button id="ltn" style="padding:1rem;font-size:1.05rem">Next <span class="chev" aria-hidden="true">›</span></button>' : '<button id="ltd" style="padding:1rem;font-size:1.05rem">Done</button>'}</div>`;
  };
  const sh = sheet(html(), () => { try { wake?.release() } catch { } });
  const redraw = () => { if (document.body.contains(sh.el)) sh.q('.sb').innerHTML = html() };
  sh.el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ltp' && i > 0) { i--; redraw() }
    else if (b.id === 'ltn' && i < steps.length - 1) { i++; redraw() }
    else if (b.id === 'ltd') sh.close();
    else if (b.dataset.tk) {
      if (timers.find(b.dataset.tk)) timers.stop(b.dataset.tk);
      else { timers.start(b.dataset.tk, `${name} · ${b.dataset.lab.split(' · ')[0]}`, +b.dataset.secs); toast('Timer started') }
    }
  };
}
async function cookNowSheet() {
  if (!KITCHEN) return;
  const [rs, ps] = await Promise.all([db.recipes.toArray(), db.pantryItems.toArray()]);
  const { canMake, needMore } = findMakeable(rs, ps, { norm: nk, staple: isStaple, convert: convertAmount });
  const make = canMake.map(x => `<button class="row" data-cook="${esc(x.recipe.id)}"><div class="t"><b>${esc(x.recipe.name)}</b><div class="s">Ready to cook</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`).join('');
  const rest = needMore.map(x => `<div class="row"><div class="t"><b>${esc(x.recipe.name)}</b><div class="s">Missing: ${x.missing.map(m => `${esc(m.name)} (${q1(m.qty)} ${esc(m.unit)})`).join(', ')}</div></div></div>`).join('');
  const hasFood = ps.some(i => +i.qty > 0);
  const sh = sheet(`<h3>What can I cook now</h3><div class="note">Tap a dish to start cooking. Your pantry updates the same way as when you mark a meal eaten.</div>${hasFood ? '' : '<div class="note">Your pantry is empty. Add items first.</div>'}${make ? `<h4>Can make now</h4>${make}` : (rest ? '<div class="s" style="color:var(--mute);margin:.4rem 0 .8rem">Nothing can be made from your pantry yet.</div>' : '')}${rest ? `<h4>Missing something</h4>${rest}` : ''}${!canMake.length && !needMore.length ? empty('plate', 'No saved recipes with ingredients yet.', '') : ''}<div style="height:.6rem"></div><button class="g" id="cnowclose" style="width:100%">Close</button>`);
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cnowclose') return sh.close();
    if (!b.dataset.cook) return;
    const r = rs.find(x => x.id === +b.dataset.cook); if (!r || b.dataset.busy) return;
    b.dataset.busy = '1'; b.disabled = true;
    sh.close();
    const { missing } = await deductIngredientsFromPantry(r.id, 1);
    toast(missing.length ? `Cooking started. Pantry was short on ${missing[0].name}` : 'Cooking started. Pantry updated');
    render(); syncSoon();
    const st = (r.steps && r.steps.length) ? r.steps : (r.instructions || []);
    if (st.length || (r.ingredients || []).length) stepsSheet(r, st);
  };
}
async function familySheet(prefill = '') {
  if (!cloud.signedIn()) return toast('Sign in to use Prepd Families.');
  const sh = sheet(`<h3>Prepd Family</h3><div id="famb"><div class="s" style="color:var(--mute)">Loading…</div></div>`);
  let st = await cloud.familyStatus();
  let codes = [], joinCode = String(prefill || new URLSearchParams(location.search).get('joincode') || '').trim().toUpperCase();
  if (joinCode) { try { const u = new URL(location.href); if (u.searchParams.has('joincode')) { u.searchParams.delete('joincode'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } } catch { } }
  const loadCodes = async () => { if (st.family && st.family.role === 'owner') { try { codes = (await cloud.familyCodes()).codes; } catch { codes = []; } } else codes = []; };
  await loadCodes();
  const copyText = async (text, msg) => {
    try { await navigator.clipboard.writeText(text); toast(msg); return true } catch { }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) toast(msg); return ok } catch { return false }
  };
  const expText = t => { try { return new Date(t).toLocaleString(curLang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const joinLink = c => cloud.familyJoinLink(c, location.origin + location.pathname);
  const draw = () => {
    const el = sh.q('#famb'); if (!el) return;
    if (st.family) {
      const owner = st.family.role === 'owner';
      const codeRows = codes.map(c => `<div class="row"><div class="t"><b data-nt style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em">${esc(c.code)}</b><div class="s"><span>Expires</span> <span data-nt>${esc(expText(c.expires))}</span></div></div><button class="r" data-frev="${esc(c.code)}" style="padding:.4rem .6rem">Revoke</button></div><div class="f" style="margin:-.2rem 0 .6rem"><button class="g" data-fcopy="${esc(c.code)}" style="flex:1">Copy code</button><button class="g" data-flink="${esc(c.code)}" style="flex:1">Copy link</button></div>`).join('');
      const invite = owner ? `<h4>Invite with a code</h4><div class="note" style="margin:.2rem 0 .6rem">Share this code or link. It works once and expires in 24 hours.</div><button id="fgen" style="width:100%;margin-bottom:.6rem">Generate code</button>${codeRows || '<div class="s" style="color:var(--mute);margin-bottom:.6rem">No active codes.</div>'}` : '<div class="note" style="margin-top:.8rem">Only the family owner can create invite codes.</div>';
      el.innerHTML = `<div class="note"><b>${esc(st.family.name)}</b> · Pantry, grocery lists, and meal plans sync across everyone in your family.</div><h4>Members</h4>${(Array.isArray(st.members) ? st.members : []).map(m => `<div class="row"><div class="t"><b>@${esc(m.username)}</b><div class="s">${esc(m.role)}</div></div></div>`).join('')}${invite}<button class="r" id="fleave" style="width:100%;margin-top:.5rem">Leave family</button>`;
    } else {
      el.innerHTML = `<div class="note">Create a family to share and sync pantries, grocery lists, and meal plans.</div><div class="f" style="margin:.4rem 0 1rem"><input id="fname" placeholder="Family name" maxlength="60" style="margin:0"><button id="fmake" style="flex:none">Create</button></div><h4>Join with code</h4><div class="f" style="margin:.4rem 0 1rem"><input id="fcode" placeholder="Enter invite code" autocomplete="off" autocapitalize="characters" maxlength="12" value="${esc(joinCode)}" style="margin:0"><button id="fjoin" style="flex:none">Join</button></div>`;
    }
  };
  draw();
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.id === 'fmake') { const nm = sh.q('#fname').value.trim(); if (!nm) return toast('Enter a family name'); busy(b, 1, 'Creating…'); await cloud.createFamily(nm); st = await cloud.familyStatus(); await loadCodes(); draw(); toast('Family created'); await cloud.resyncShared?.(); cloud.sync() }
      else if (b.id === 'fgen') { busy(b, 1, 'Generating…'); await cloud.createFamilyCode(); codes = (await cloud.familyCodes()).codes; draw(); toast('Code created') }
      else if (b.dataset.fcopy) { await copyText(b.dataset.fcopy, 'Code copied') }
      else if (b.dataset.flink) { await copyText(joinLink(b.dataset.flink), 'Link copied') }
      else if (b.dataset.frev) { busy(b, 1, '…'); await cloud.revokeFamilyCode(b.dataset.frev); codes = (await cloud.familyCodes()).codes; draw(); toast('Code revoked') }
      else if (b.id === 'fjoin') {
        const code = cloud.normalizeJoinCode(sh.q('#fcode').value);
        if (!code) return toast('Enter a valid invite code.');
        busy(b, 1, '…');
        try { await cloud.joinFamilyWithCode(code); st = await cloud.familyStatus(); codes = []; joinCode = ''; draw(); toast('Joined family'); await cloud.resyncShared?.(); cloud.sync() }
        catch (x) { busy(b, 0, 'Join'); toast(x.message) }
      }
      else if (b.id === 'fleave') { await cloud.leaveFamily(); st = await cloud.familyStatus(); codes = []; draw(); toast('Left family'); await cloud.resyncShared?.(); cloud.sync() }
    } catch (x) { toast(x.message); draw() }
  };
}
function drawTimers() {
  const tb = $('#tb'), list = timers.all(), have = new Map([...tb.children].map(c => [c.dataset.id, c]));
  for (const [id, c] of have) if (!list.some(t => t.id === id)) c.remove();
  for (const t of list) {
    let c = have.get(t.id);
    if (!c) {
      c = document.createElement('div'); c.className = 'tchip'; c.dataset.id = t.id;
      c.innerHTML = ic('clock', 14) + '<span class="tl"></span><button aria-label="Stop timer">✕</button>'; c.querySelector('button').dataset.stop = t.id; tb.append(c)
    }
    const sp = c.querySelector('.tl'), txt = `${t.label} · ${fmtTime(timers.left(t))}`;
    if (sp.textContent !== txt) sp.textContent = txt;
  }
}
$('#tb').onclick = e => { const id = e.target.closest('button')?.dataset.stop; if (id) timers.stop(id) };
timers.onTick(drawTimers);
addEventListener('prepd-timer-done', async e => {
  const t = e.detail; toast(`${t.label} is done`); drawTimers();
  if (notifState() === 'granted') {
    try {
      const reg = await navigator.serviceWorker?.ready, o = { body: t.label, tag: 'timer-' + t.id, icon: '/icon-192.png', vibrate: [300, 150, 300] };
      reg ? reg.showNotification('Timer done', o) : new Notification('Timer done', o)
    } catch { }
  }
});
async function mealSheet(id) {
  if (!KITCHEN) return basicMealSheet(id);
  const p = await db.mealPlans.get(id), r = p && await db.recipes.get(p.recipeId);
  if (!p || !r) { toast('That meal is no longer in your plan.'); return render(); }
  const steps0 = r.steps?.length ? r.steps : (r.instructions || []), srv = Math.max(1, Math.min(1000, +r.servings || 1)), por = Number.isFinite(+p.portions) ? Math.max(0, Math.min(10000, +p.portions)) : Math.max(0, Math.min(10000, (+p.scale || 1) * srv)), srcU = safeUrl(r.sourceUrl || r.source_url);
  const src = srcU ? `<div style="color:var(--mute);font-size:.88rem;margin-bottom:.8rem">Source: <a href="${esc(srcU)}" target="_blank" rel="noopener noreferrer" style="color:var(--acc)">${esc(r.source_title || hostOf(srcU))}</a></div>` : '';
  const kcEach = Math.round(kcal(r) / srv);
  const view = `<h3>${esc(r.name)}</h3><div class="rm"><div><b>${q1(por)}</b><span>Portions</span></div><div><b>${srv}</b><span>Serves</span></div>${r.ingredients.length && kcEach > 0 ? `<div><b>${kcEach}</b><span>kcal each</span></div>` : ''}</div>${src}${steps0.length || r.ingredients.length ? '<button id="cook" style="width:100%;margin-bottom:.5rem">Open recipe</button>' : ''}<div class="f">${p.logged ? '' : '<button class="g" id="eat">I ate this</button>'}<button class="g" id="ed">Edit</button></div><button class="r" id="rm" style="width:100%;margin-top:.4rem">Remove from plan</button>`;
  const edit = `<h3>Edit meal</h3><input id="nm" aria-label="Meal name" value="${esc(r.name)}" maxlength="80"><h4>Ingredients</h4><textarea id="tx" aria-label="Ingredients" maxlength="5000">${esc(r.text || '')}</textarea><div class="f" style="align-items:center"><span>This dish serves</span><input id="sr" type="number" min="1" step="1" value="${srv}" aria-label="This dish serves" style="margin:0"></div><div class="f" style="align-items:center;margin:.5rem 0 .8rem"><span>My portions</span><input id="pp" type="number" min="0.5" step="0.5" value="${por}" aria-label="My portions" style="margin:0"></div><h4>Steps</h4><textarea id="stx" maxlength="5000" placeholder="One step per line…" style="min-height:8rem">${esc(steps0.join('\n'))}</textarea><div class="err" id="er"></div><div class="f"><button id="sv">Save changes</button><button class="g" id="bk">Back</button></div><button class="r" id="dm" style="width:100%;margin-top:.4rem">Delete meal from all plans and saved meals</button>`;
  const sh = sheet(view), body = sh.q('.sb');
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cook') stepsSheet(r, steps0, p);
    if (b.id === 'ed') body.innerHTML = edit;
    if (b.id === 'bk') body.innerHTML = view;
    if (b.id === 'rm') { await db.mealPlans.delete(id); sh.close(); render(); syncSoon() }
    if (b.id === 'dm' && await confirmDel(b)) { await delRecipe(r.id); sh.close(); toast('Meal deleted'); render(); syncSoon() }
    if (b.id === 'eat') {
      if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;
      try {
        const { missing, alreadyLogged } = await deductIngredientsFromPantry(r.id, planScale(p, r), { planId: id });
        burst(b); sh.close();
        if (!alreadyLogged) toast(missing.length ? `Logged. Pantry was short on ${missing[0].name}` : 'Logged. Pantry updated');
        render(); syncSoon(); setTimeout(maybeSavePrompt, 450)
      } catch (x) { delete b.dataset.busy; b.disabled = false; toast(x.message || 'Couldn’t log that meal. Try again.') }
    }
    if (b.id === 'sv') {
      const name = clean(sh.q('#nm').value), text = cleanText(sh.q('#tx').value), er = sh.q('#er');
      if (!name || (!text && r.ingredients.length)) return er.textContent = 'Name and ingredients can’t be empty.';
      busy(b, 1, 'Saving…');
      const serves = Math.max(1, Math.round(+sh.q('#sr').value) || 1), portions = Math.max(.25, +sh.q('#pp').value || 1);
      try {
        const ch = { name, servings: serves, steps: splitSteps(cleanText(sh.q('#stx').value)) }; if (text && text !== r.text) { ch.text = text; ch.ingredients = await parseIngredients(text) }
        await db.recipes.update(r.id, ch); await db.mealPlans.update(id, { portions }); sh.close(); toast('Saved'); render(); syncSoon()
      }
      catch (x) { er.textContent = x.message; busy(b, 0, 'Save changes') }
    }
  };
}
let soonOnly = false;
async function renderPantry() {
  const g = renderGen, all = await db.pantryItems.toArray(), sc = await sv.counts();
  if (g !== renderGen) return;
  const it = all.sort((a, b) => (left(a) ?? 9e3) - (left(b) ?? 9e3)), soon = it.filter(i => status(i) !== 'ok');
  if (!soon.length) soonOnly = false;
  const list = soonOnly ? soon : it;
  head('Pantry', it.length ? `${it.length} item${it.length > 1 ? 's' : ''}` + (sc.used + sc.tossed ? ` · ${sc.used} used · ${sc.tossed} tossed` : '') : '');
  const last = habits.daysSinceCheckin(), due = habits.checkinDue(it.length);
  const row = i => {
    const p = i.capacity ? Math.min(1, i.qty / i.capacity) : 1, st = status(i), l = left(i);
    const bd = st === 'expired' ? '<span class="use x">Expired</span>' : st === 'soon' ? `<span class="use">${l === 0 ? 'Use today' : l === 1 ? 'Use tomorrow' : 'Use in ' + l + ' days'}</span>` : i.loc === 'freezer' ? '<span class="use f">Frozen</span>' : '';
    const inner = `${badge(i.name)}<div class="t"><b>${esc(i.name)}</b>${bd} <span class="s">${esc(amt(i))}${i.loc && i.loc !== 'pantry' && LOCL[i.loc] ? ' · ' + esc(String(LOCL[i.loc]).toLowerCase()) : ''}</span><div class="bt"><div class="bf ${p < .2 ? 'low' : ''}" style="width:${p * 100}%"></div></div>`;
    if (st === 'ok') return `<button class="row" data-i="${esc(i.id)}">${inner}</div></button>`;
    return `<div class="row sx" data-i="${esc(i.id)}" role="button" tabindex="0">${inner}<div class="seg q"><button data-q="used" data-id="${esc(i.id)}">Used</button>${i.loc === 'freezer' ? '' : `<button data-q="freeze" data-id="${esc(i.id)}">Freeze</button>`}<button data-q="tossed" data-id="${esc(i.id)}">Tossed</button></div></div></div>`;
  };
  m.innerHTML = (due ? `<div class="nudge"><span class="nem">${ic('basket', 22)}</span><div class="t"><b>Pantry check</b><div class="s">${last === null ? 'Not done yet' : `Last checked ${last} day${last === 1 ? '' : 's'} ago`}.</div></div><button id="ck">Start</button></div>` : '')
    + (soon.length ? `<div class="nudge"><span class="nem">${ic('clock', 22)}</span><div class="t"><b>${soon.length} to use soon</b><div class="s">${soon.slice(0, 3).map(i => esc(i.name)).join(', ')}${soon.length > 3 ? '…' : ''}</div></div><button id="uc">Cook</button></div>` : '')
    + `<div class="chips" style="margin-bottom:.8rem"><button class="cp" id="rcp">Scan receipt</button><button class="cp" id="blk">Bulk add</button>${soon.length ? `<button class="cp${soonOnly ? ' on' : ''}" id="sof">Use soon (${soon.length})</button>` : ''}</div>`
    + (list.length ? list.map(row).join('') : empty('basket', 'Pantry is empty', 'Add items, scan a receipt, or check things off your grocery list.'))
    + '<button class="fab" data-new aria-label="Add item">+</button>';
  m.onclick = async e => {
    const b = e.target.closest('button');
    if (b) {
      const d = b.dataset;
      if (d.q) { await sv.act(+d.id, d.q); if (d.q === 'freeze') toast('Frozen. Lasts about 3 months'); else { burst(b); toast(d.q === 'used' ? 'Nothing wasted' : 'Tossed') } render(); syncSoon(); return }
      if (b.id === 'ck') return checkinSheet();
      if (b.id === 'uc') return useSheet();
      if (b.id === 'rcp') return bulkSheet(true);
      if (b.id === 'blk') return bulkSheet();
      if (b.id === 'sof') { soonOnly = !soonOnly; return render() }
      if ('new' in d) return itemSheet();
      if (d.i) return itemSheet(await db.pantryItems.get(+d.i));
      return
    }
    const r = e.target.closest('[data-i]'); if (r) itemSheet(await db.pantryItems.get(+r.dataset.i));
  };
  m.onkeydown = async e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const r = e.target.closest?.('.row.sx[data-i]'); if (!r || e.target !== r) return;
    e.preventDefault(); itemSheet(await db.pantryItems.get(+r.dataset.i));
  };
}
async function useSheet() {
  firstUse('soon', 650);
  const sh = sheet('<h3>Use these soon</h3>' + empty('clock', 'Finding ideas…'));
  const { soon, list } = await sv.recommend(), hr = new Date().getHours(), slot = hr < 11 ? 'breakfast' : hr < 16 ? 'lunch' : 'dinner', body = sh.q('.sb');
  const draw = (ideas = []) => {
    body.innerHTML = `<h3>Use these soon</h3>` + (soon.length ? `<div style="margin-bottom:.6rem">${soon.map(i => { const l = left(i); return `<span class="chip">${esc(i.name)} · ${l < 0 ? 'expired' : l === 0 ? 'today' : l + 'd'}</span>` }).join('')}</div>`
      + (list.length ? list.map(r => `<div class="row"><div class="t"><b>${esc(r.name)}</b><div class="s">Uses ${r.use.map(esc).join(', ')}${r.mins ? ` · about ${r.mins} min` : ''} · you have ${r.cover}%${r.miss.length ? `<br>Missing: ${r.miss.slice(0, 3).map(esc).join(', ')}${r.miss.length > 3 ? '…' : ''}` : ''}</div></div><button data-plan="${esc(r.id)}">Plan</button></div>`).join('') : '<div class="s" style="color:var(--mute);margin-bottom:.6rem">None of your saved meals use these yet.</div>')
      + (ideas.length ? `<h4>More ideas</h4><div class="chips">${ideas.map(x => `<button class="cp" data-idea="${esc(x.name)}" data-mid="${esc(x.id || '')}">${esc(x.name)}</button>`).join('')}</div>` : '')
      : empty('check', 'Nothing is expiring soon', 'Everything is fresh.'))
  };
  draw();
  if (soon.length) sv.ideas(soon.map(i => i.name)).then(x => { if (document.body.contains(sh.el)) draw(x) });
  sh.el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.plan) { if (b.dataset.busy) return; b.dataset.busy = '1'; sh.close(); sel = today(); plan(slot, +b.dataset.plan, 1) }
    if (b.dataset.idea) { sh.close(); sel = today(); addSheet(slot, b.dataset.idea, b.dataset.mid) }
  };
}
function bulkSheet(scan) {
  firstUse('receipt', 650);
  const SC = 'Scan receipt photo';
  const sh = sheet(`<h3>Stock your pantry</h3><div class="note">Scan a receipt or paste items, one per line. Expiry dates are filled in for you.</div><button class="g" id="sc" style="width:100%;margin-bottom:.8rem">${SC}</button><input type="file" id="rf" accept="image/*" hidden><textarea id="bx" aria-label="Items, one per line" maxlength="8000" placeholder="milk 1 L&#10;2 kg onions&#10;paneer 200 g&#10;AMUL BUTTER 500G 285.00"></textarea><div class="err" id="er"></div><button id="rd" style="width:100%">Read items</button>`);
  const body = sh.q('.sb'), main = body.innerHTML; let rows = [];
  const draw = () => { body.innerHTML = `<h3>Check items</h3><div class="note">${rows.length} item${rows.length === 1 ? '' : 's'}. Expiry dates are estimates. Change any you like.</div>${rows.map((r, k) => `<div class="row rvr"><div class="t"><input class="ni${r.warn ? ' warnb' : ''}" data-k="${k}" value="${esc(r.name)}" maxlength="80" aria-label="Name">${r.warn ? `<div class="sus">${r.unread ? 'Couldn’t read this line. Check the photo and type the name.' : 'Not sure about this one. Check it or remove it.'}</div>` : ''}${r.snap && (r.warn || r.show) ? `<button class="cp" data-sn="${k}" style="margin:.1rem 0 .5rem">${r.show ? 'Hide receipt line' : 'Show receipt line'}</button>` : ''}${r.show && r.img ? `<img class="snip" src="${esc(r.img)}" alt="Receipt line">` : ''}<div class="f"><input class="qi" data-k="${k}" type="number" step="any" inputmode="decimal" value="${q1(r.qty)}" aria-label="Amount">${unitSel('', okUnit(r.unit), `class="ui" data-k="${k}" aria-label="Unit"`)}</div><div class="f" style="margin-top:.5rem"><select class="li" data-k="${k}" aria-label="Storage">${LOCS.map(l => `<option value="${l}"${l === r.loc ? ' selected' : ''}>${LOCL[l]}</option>`).join('')}</select><input class="ei" data-k="${k}" type="date" value="${esc(r.expiry)}" aria-label="Expires"></div></div><button class="r" data-rm="${k}" aria-label="Remove">✕</button></div>`).join('')}<div class="err" id="er"></div><button id="ok" style="width:100%">Add to pantry</button><button class="g" id="back" style="width:100%;margin-top:.5rem">Back</button>` };
  const load = async (entries, strict) => {
    const items = await sv.readEntries(entries, strict); if (!items.length) throw new Error(strict ? 'No food items found on that receipt.' : 'No items found.');
    rows = items.map(i => { const s = stamp(i.name); return { name: i.name, qty: i.qty, unit: okUnit(i.unit), warn: !!(i.suspect || i.unknown || i.low || i.unread), unread: !!i.unread, snap: i.src?.snap, est: s.expiry, loc0: s.loc, locTouched: false, expTouched: false, ...s } }); draw();
    if (items.skipped) toast(`Skipped ${items.skipped} non-food line${items.skipped > 1 ? 's' : ''}`);
  };
  sh.el.onchange = async e => {
    const t = e.target, k = +t.dataset.k;
    if (t.id === 'rf') {
      const f = t.files[0]; if (!f) return; const b = sh.q('#sc'), er = sh.q('#er'); er.textContent = ''; busy(b, 1, 'Reading…');
      try { await load((await sv.scan(f, x => busy(b, 1, x))).entries, true); return }
      catch (x) { busy(b, 0, SC); er.textContent = x.message === 'No food items found on that receipt.' ? x.message + ' Paste the items below instead.' : 'Couldn’t read that photo. Paste the items below instead.' }
      t.value = ''; return
    }
    const r = rows[k]; if (!r) return;
    if (t.classList.contains('ni')) {
      r.name = clean(t.value) || r.name;
      const s = stamp(r.name, {});
      if (!r.locTouched) { r.loc = s.loc; r.loc0 = s.loc }
      if (!r.expTouched) { r.expiry = stamp(r.name, { loc: r.loc }).expiry; r.est = r.expiry }
      r.warn = false; draw();
    }
    else if (t.classList.contains('qi')) r.qty = Math.max(0, +t.value || 0);
    else if (t.classList.contains('ui')) r.unit = t.value;
    else if (t.classList.contains('li')) {
      r.loc = t.value; r.locTouched = true;
      if (!r.expTouched) { r.expiry = stamp(r.name, { loc: t.value }).expiry; r.est = r.expiry }
      draw();
    }
    else if (t.classList.contains('ei')) { r.expiry = t.value || r.expiry; r.expTouched = true }
  };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const er = sh.q('#er');
    if (b.id === 'sc') return sh.q('#rf').click();
    if (b.id === 'rd') {
      const ls = sv.receiptLines(cleanText(sh.q('#bx').value, 8000)); if (!ls.length) return er.textContent = 'Paste at least one item.';
      busy(b, 1, 'Reading…'); try { await load(ls.map(line => ({ line }))) } catch (x) { er.textContent = x.message; busy(b, 0, 'Read items') } return
    }
    if (b.dataset.sn) { const r = rows[+b.dataset.sn]; r.show = !r.show; if (r.show && r.img === undefined) { try { r.img = r.snap() } catch { r.img = null } } if (r.show && !r.img) { r.show = false; r.snap = null } draw(); return }
    if (b.dataset.rm) { rows.splice(+b.dataset.rm, 1); draw(); return }
    if (b.id === 'back') { body.innerHTML = main; rows = []; return }
    if (b.id === 'ok') {
      const it = rows.filter(r => r.qty > 0 && clean(r.name) && UNITS.includes(r.unit));
      if (!it.length) return er.textContent = 'Keep at least one item with an amount.';
      busy(b, 1, 'Adding…');
      for (const r of it) {
        if (r.expiry !== r.est && r.loc !== 'freezer') learnShelf(r.name, { days: diffD(r.expiry, today()), w: .5 }).catch(() => { });
        if (r.loc !== r.loc0 && r.loc !== 'freezer') learnShelf(r.name, { loc: r.loc }).catch(() => { });
      }
      await stockInMany(it.map(r => ({ name: clean(r.name), qty: r.qty, unit: r.unit, o: { loc: r.loc, expiry: r.expiry, bought: today() } })));
      habits.record('grocery').catch(() => { }); sh.close(); burst(b); toast(`${it.length} item${it.length > 1 ? 's' : ''} added`); render(); syncSoon(); setTimeout(maybeSavePrompt, 450);
    }
  };
  if (scan) sh.q('#rf').click();
}
function itemSheet(it) {
  const quick = it ? `<div class="seg q" style="margin:0 0 .8rem"><button data-q="used">Used</button>${it.loc === 'freezer' ? '' : '<button data-q="freeze">Freeze</button>'}<button data-q="tossed">Tossed</button></div>` : '';
  const sh = sheet(`<h3>${it ? 'Edit item' : 'Add to pantry'}</h3>${quick}<input id="nm" placeholder="Name" maxlength="80" value="${it ? esc(it.name) : ''}"><div class="f"><input id="q" type="number" inputmode="decimal" placeholder="Amount" aria-label="Amount" value="${it ? q1(it.qty) : ''}">${unitSel('u', it ? okUnit(it.unit) : 'g')}</div><div class="f"><select id="lc" aria-label="Storage">${LOCS.map(l => `<option value="${l}"${l === (it?.loc || 'pantry') ? ' selected' : ''}>${LOCL[l]}</option>`).join('')}</select><input id="ex" type="date" value="${esc(it?.expiry || '')}" aria-label="Expires"></div><div class="uh" id="eh">${it?.expiry ? '' : 'The expiry date fills in when you type a name.'}</div><div class="err" id="er"></div><button id="sv" style="width:100%">${it ? 'Save' : 'Add item'}</button>${it ? '<button class="r" id="rm" style="width:100%;margin-top:.4rem">Remove</button>' : ''}`);
  let t, touched = !!it, estEx = it?.expiry || '', loc0 = it?.loc || 'pantry';
  const fill = () => { const n = clean(sh.q('#nm').value); if (!n) return; const s = stamp(n, {}); sh.q('#lc').value = s.loc; sh.q('#ex').value = s.expiry; estEx = s.expiry; loc0 = s.loc; sh.q('#eh').textContent = 'Estimated expiry. Change it if you like.' };
  sh.el.oninput = e => { if (e.target.id !== 'nm' || touched) return; clearTimeout(t); t = setTimeout(fill, 150) };
  sh.el.onchange = e => {
    if (e.target.id === 'lc') { touched = true; const n = clean(sh.q('#nm').value); if (n) { estEx = stamp(n, { loc: e.target.value }).expiry; sh.q('#ex').value = estEx } }
    if (e.target.id === 'ex') touched = true;
  };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) { await sv.act(it.id, b.dataset.q); sh.close(); render(); syncSoon(); return }
    if (b.id === 'rm') { await db.pantryItems.delete(it.id); sh.close(); render(); syncSoon() }
    if (b.id === 'sv') {
      const name = clean(sh.q('#nm').value), qty = +sh.q('#q').value, unit = sh.q('#u').value, loc = sh.q('#lc').value, ex = sh.q('#ex').value;
      if (!name || !(qty > 0) || !UNITS.includes(unit)) return sh.q('#er').textContent = 'Enter a name, an amount, and unit g, ml, pcs, tsp, tbsp or cup.';
      let capacity = qty;
      if (it) { let cap = it.capacity || 0; if (it.unit !== unit && cap) cap = convertAmount(cap, it.unit, unit, name); capacity = Math.max(cap, qty) }
      if (b.dataset.busy) return; b.dataset.busy = '1'; b.disabled = true;
      try {
        const s = stamp(name, { loc, expiry: ex || undefined, bought: it?.bought });
        if (ex && ex !== estEx && loc !== 'freezer') learnShelf(name, { days: diffD(ex, s.bought), w: .5 }).catch(() => { });
        if (loc !== loc0 && loc !== 'freezer') learnShelf(name, { loc }).catch(() => { });
        it ? await db.pantryItems.update(it.id, { name, qty, unit, capacity, ...s }) : await db.pantryItems.add({ name, qty, unit, capacity, ...s });
        sh.close(); render(); syncSoon(); setTimeout(maybeSavePrompt, 450)
      } catch (x) { delete b.dataset.busy; b.disabled = false; sh.q('#er').textContent = x.message || 'Couldn’t save that item.' }
    }
  };
}
const amt = i => { const u = okUnit(i.unit); return ['g', 'ml', 'pcs'].includes(u) ? sizeText(i.qty, u) : `${q1(i.qty)} ${u}`; };
const saveSet = (key, value) => db.appSettings.put({ key, value });
async function loadPrefs() { await Promise.all([loadProfiles(), loadCorrections(), habits.loadHabits(), loadOverrides(), loadLists(), loadShelf(), loadHelp(), loadGH()]); const [p, s, f, dv, gg] = await Promise.all([db.appSettings.get('packs'), db.appSettings.get('staples'), db.appSettings.get('features'), db.appSettings.get('diet'), db.appSettings.get('groceryGroup')]); setPrefs({ packs: p?.value || {}, staples: s?.value || [] }); diet.setDiet(dv?.value); KITCHEN = f?.value?.kitchen !== false; GROUP_GROCERY = gg?.value !== false }
function packSheet(name) {
  const p = name ? pkgFor({ name, unit: 'g' }) : null;
  const big = p && p.size >= 1000 && p.size % 1000 === 0 && (p.unit === 'g' || p.unit === 'ml');
  const pv = !p ? { size: '', unit: 'g' } : big ? { size: p.size / 1000, unit: p.unit === 'g' ? 'kg' : 'l' } : { size: p.size, unit: p.unit };
  const names = ['bag', 'pack', 'packet', 'bottle', 'jar', 'carton', 'tub', 'can', 'box', 'bunch', 'tray', 'block']; if (p && !names.includes(p.n)) names.unshift(p.n);
  const sh = sheet(`<h3>${name ? esc(name) : 'Pack size'}</h3>${name ? '' : '<input id="pn" placeholder="Item name" maxlength="80">'}<div class="f"><select id="pl" aria-label="Pack type">${names.map(n => `<option value="${esc(n)}"${n === (p?.n || 'pack') ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div><div class="f"><input id="ps" type="number" inputmode="decimal" placeholder="Size" aria-label="Pack size" value="${pv.size}">${unitSel('pu', pv.unit, '', ['g', 'kg', 'ml', 'l', 'pcs'])}</div><div class="err" id="er"></div><button id="sv" style="width:100%">Save</button>${p?.custom ? '<button class="r" id="rs" style="width:100%;margin-top:.4rem">Reset to default</button>' : ''}`);
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = clean(name || sh.q('#pn')?.value || '').toLowerCase(), cur = (await db.appSettings.get('packs'))?.value || {};
    if (b.id === 'rs') delete cur[k];
    else if (b.id === 'sv') {
      let size = +sh.q('#ps').value, unit = sh.q('#pu').value; const n = sh.q('#pl').value || 'pack';
      if (!k || !(size > 0)) return sh.q('#er').textContent = 'Enter an item and a size greater than 0.';
      if (unit === 'kg') { size *= 1000; unit = 'g' } else if (unit === 'l') { size *= 1000; unit = 'ml' }
      cur[k] = { n, size: Math.round(size * 100) / 100, unit }
    }
    else return;
    await saveSet('packs', cur); await loadPrefs(); sh.close(); toast('Saved'); render(); syncSoon();
  };
}
let packsOpen = false, CSRC = null;
const pkRow = l => `<div class="acct"><div class="av">${ic('key', 22)}</div><div class="t"><b>Passkeys</b><div class="s">${l.length ? 'Sign in or reset your password with any of them.' : 'Use your fingerprint or Face ID to sign in, or to reset your password if you forget it.'}</div></div><button class="g" id="pkadd">${l.length ? 'Add another' : 'Set up'}</button></div>${l.map(p => `<div class="row"><div class="t"><b>${esc(p.label)}</b><div class="s">Added ${new Date(p.at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</div></div><button class="r" data-pkid="${esc(p.id)}">Remove</button></div>`).join('')}`;
const pkRefresh = async () => { const el = $('#pkrow'); if (el) el.innerHTML = pkRow(await pk.status()) };
const LGT = { privacy: 'Privacy Policy', terms: 'Terms', cookies: 'Cookie Policy' };
const leafBadge = (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`;
async function loadInviteNudge() { return normalizeInviteNudge((await db.appSettings.get(INVITE_NUDGE_KEY))?.value); }
async function updateInviteNudge(fn) { const cur = await loadInviteNudge(), next = fn(cur); await saveSet(INVITE_NUDGE_KEY, next); return next; }
async function markInviteShared() { try { await updateInviteNudge(s => markSharedInviteNudge(s, Date.now())); } catch { } }
let INVITE_NUDGE_CHECKED = false;
async function maybeInviteNudge(fresh, sharedPlan) {
  if (INVITE_NUDGE_CHECKED) return;
  INVITE_NUDGE_CHECKED = true;
  const s = referral.status();
  if (!s) return;
  const state = await loadInviteNudge();
  const blocked = !!fresh || !!sharedPlan || SHARED || sheetStack.length > 0 || document.visibilityState !== 'visible';
  if (!shouldShowInviteNudge({ now: Date.now(), enabled: referral.isOn(), signedIn: cloud.signedIn(), blocked, joinedAt: s.joinedAt, lastInviteAt: s.lastInviteAt, lastSharedAt: state.lastSharedAt, disabled: state.disabled, snoozeUntil: state.snoozeUntil })) return;
  inviteNudgeSheet();
}
function inviteNudgeSheet() {
  const sh = sheet(`<h3>Invite a friend</h3><div class="note">Share your week plan with a friend. When they join and plan a few meals, you earn rewards.</div><button id="invnudgego" style="width:100%">Invite a friend</button><button class="r" id="invnudgeno" style="width:100%;margin-top:.4rem;color:var(--acc)">Not now</button>`, () => { updateInviteNudge(s => snoozeInviteNudge(s, Date.now())).catch(() => { }); });
  sh.el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'invnudgego') { sh.close(); setTimeout(inviteSheet, 380) }
    else if (b.id === 'invnudgeno') sh.close();
  };
}
let FEEDBACK_CHECKED = false;
const loadFeedbackState = async () => normalizeFeedbackState((await db.appSettings.get(FEEDBACK_KEY))?.value);
async function markFeedbackAskedLocally() {
  try { const next = markAskedFeedback(await loadFeedbackState(), cloud.username(), Date.now()); await saveSet(FEEDBACK_KEY, next); return next } catch { return null }
}
async function snoozeFeedbackLocally() {
  try { const next = snoozeFeedback(await loadFeedbackState(), cloud.username(), Date.now()); await saveSet(FEEDBACK_KEY, next); return next } catch { return null }
}
async function maybeFeedback(fresh, sharedPlan, tries = 0) {
  if (FEEDBACK_CHECKED || !cloud.signedIn()) return;
  FEEDBACK_CHECKED = true;
  if (!!fresh || !!sharedPlan || SHARED || document.visibilityState !== 'visible') return;
  if (sheetStack.length > 0) {
    if (tries < 20) setTimeout(() => { FEEDBACK_CHECKED = false; maybeFeedback(false, null, tries + 1).catch(() => { }) }, 1200);
    return;
  }
  const [st, local] = await Promise.all([cloud.feedbackStatus(), loadFeedbackState().catch(() => normalizeFeedbackState(null))]);
  if (!shouldShowFeedback({ now: Date.now(), available: st.available, asked: st.asked, eligible: st.eligible, joinedAt: st.joinedAt, account: cloud.username(), local })) return;
  if (sheetStack.length > 0) {
    if (tries < 20) setTimeout(() => { FEEDBACK_CHECKED = false; maybeFeedback(false, null, tries + 1).catch(() => { }) }, 1200);
    return;
  }
  feedbackSheet();
}
function feedbackSheet() {
  let settled = false, rating = 0, sending = false;
  const stars = () => [1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" aria-label="Rate ${n} out of 5" aria-pressed="${rating >= n}" class="r" style="font-size:1.9rem;line-height:1;padding:.25rem .35rem;background:none;box-shadow:none;color:${rating >= n ? 'var(--acc)' : 'var(--mute)'}">★</button>`).join('');
  const askHtml = () => `<h3>How is Prepd going?</h3><div class="note">You’ve used Prepd for a week. Tell us what you think.</div><button id="fbgo" style="width:100%">Give feedback</button><button class="r" id="fbno" style="width:100%;margin-top:.4rem;color:var(--acc)">Not now</button>`;
  const rateHtml = () => `<h3>Rate Prepd</h3><div class="note">Tap a star to rate from 1 to 5.</div><div id="fbstars" role="group" aria-label="Rating" style="display:flex;justify-content:center;gap:.15rem;margin:.2rem 0 .7rem">${stars()}</div><textarea id="fbc" maxlength="${MAX_COMMENT}" rows="3" placeholder="Tell us more (optional)" aria-label="Comment (optional)" style="min-height:5.5rem"></textarea><div class="err" id="fber"></div><button id="fbsend" style="width:100%">Send feedback</button><button class="r" id="fbno" style="width:100%;margin-top:.4rem;color:var(--acc)">Not now</button>`;
  let menuOpen = false, cleanup = () => { };
  const sh = sheet(askHtml(), () => { cleanup(); if (!settled) { settled = true; snoozeFeedbackLocally().catch(() => { }) } });
  const grab = sh.q('.grab');
  const more = document.createElement('button');
  more.type = 'button'; more.id = 'fbmore'; more.className = 'fbmore';
  more.setAttribute('aria-label', 'More options'); more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
  more.innerHTML = '<span aria-hidden="true" style="font-size:1.5rem;line-height:1;display:block;margin-top:-.35rem">⋮</span>';
  more.style.cssText = 'position:absolute;inset-inline-end:3.5rem;top:.3rem;width:2.75rem;height:2.75rem;padding:0;border-radius:50%;background:none;box-shadow:none;color:var(--mute);display:grid;place-items:center;touch-action:manipulation;';
  const menu = document.createElement('div');
  menu.id = 'fbmenu'; menu.className = 'fbmenu'; menu.setAttribute('role', 'menu'); menu.hidden = true;
  menu.style.cssText = 'position:absolute;inset-inline-end:3.5rem;top:3.15rem;z-index:2;min-width:11.5rem;max-width:calc(100% - 1.5rem);padding:.3rem;border-radius:.9rem;background:var(--card,#fff);border:1px solid var(--line,#f3e1e0);box-shadow:0 8px 24px rgba(120,20,15,.18);';
  const hideIt = document.createElement('button');
  hideIt.type = 'button'; hideIt.id = 'fbhide'; hideIt.setAttribute('role', 'menuitem');
  hideIt.textContent = 'Don’t show this again';
  hideIt.style.cssText = 'width:100%;min-height:2.75rem;padding:.65rem .8rem;border-radius:.65rem;background:none;box-shadow:none;color:var(--mute);font-size:.875rem;font-weight:600;text-align:start;white-space:normal;';
  menu.append(hideIt); grab.append(more, menu);
  const setMenu = open => { menuOpen = !!open; menu.hidden = !menuOpen; more.setAttribute('aria-expanded', menuOpen ? 'true' : 'false') };
  const outside = e => { if (menuOpen && !menu.contains(e.target) && !more.contains(e.target)) setMenu(false) };
  document.addEventListener('pointerdown', outside, true);
  cleanup = () => { document.removeEventListener('pointerdown', outside, true); setMenu(false) };
  for (const el of [more, menu]) el.addEventListener('pointerdown', e => e.stopPropagation());
  const draw = () => {
    sh.q('.sb').innerHTML = rateHtml();
    sh.q('#fbstars').onclick = e => {
      const b = e.target.closest('button'); if (!b || sending) return;
      const n = normalizeRating(b.dataset.star); if (!n) return;
      rating = n;
      sh.q('#fbstars').innerHTML = stars();
      const er = sh.q('#fber'); if (er) er.textContent = '';
    };
  };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fbmore') { setMenu(!menuOpen); return; }
    if (b.id === 'fbhide') {
      if (sending) return;
      settled = true; setMenu(false); sh.close(); markFeedbackAskedLocally().catch(() => { }); return;
    }
    if (b.id === 'fbgo') { setMenu(false); return draw(); }
    if (b.id === 'fbno') {
      if (sending) return;
      settled = true; sh.close(); snoozeFeedbackLocally().catch(() => { }); return;
    }
    if (b.id === 'fbsend') {
      if (sending) return;
      const er = sh.q('#fber'), v = validateFeedback({ rating, comment: sh.q('#fbc')?.value || '' });
      if (!v.ok) { if (er) er.textContent = v.error; return }
      sending = true; busy(b, 1, 'Sending…'); sh.lock(true);
      let res = { ok: false, recorded: false };
      try { res = await cloud.saveFeedback({ action: 'submitted', rating: v.value.rating, comment: v.value.comment }) }
      catch { res = { ok: false, recorded: false } }
      finally { sending = false; sh.lock(false); busy(b, 0, 'Send feedback') }
      if (!res || res.ok !== true) {
        if (er) er.textContent = 'Couldn’t send feedback. Check your connection and try again.';
        return;
      }
      settled = true;
      sh.close(); toast('Thanks for your feedback!');
      markFeedbackAskedLocally().catch(() => { });
    }
  };
}
const recoveryText = codes => `Prepd recovery codes\nAccount: ${who() || 'your account'}\n\n${codes.join('\n')}\n\nEach code works once. Keep them private.\n`;
const recoveryBlock = codes => `<h3>Save your recovery codes</h3><div class="note">Use one code to reset your password if you forget it. Each code works once. Keep them somewhere safe.</div><div class="acct" data-nt style="display:block;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:1rem;line-height:1.7;white-space:pre">${codes.map(esc).join('\n')}</div><div class="err" id="rcer"></div><div class="f"><button class="g" id="rccopy">Copy all</button><button class="g" id="rcdl">Download</button></div>`;
async function copyPlain(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { }
  try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok } catch { return false }
}
function downloadCodes(codes) {
  try { const url = URL.createObjectURL(new Blob([recoveryText(codes)], { type: 'text/plain' })); const a = document.createElement('a'); a.href = url; a.download = 'prepd-recovery-codes.txt'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Saved prepd-recovery-codes.txt') } catch { toast('Couldn’t download. Copy the codes instead.') }
}
function wireRecovery(codes, root, next) {
  root.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'rccopy') { toast(await copyPlain(recoveryText(codes)) ? 'Codes copied' : 'Couldn’t copy. Select and copy the codes.'); return }
    if (b.id === 'rcdl') { downloadCodes(codes); return }
    if (b.id === 'rcok') { if (next) next(); }
  };
}
function recoverySheet() {
  if (!cloud.signedIn()) return toast('Sign in first.');
  const sh = sheet(`<h3>Recovery codes</h3><div class="note">Recovery codes let you reset your password if you forget it. They are shown once and stored only as protected hashes. New codes replace all old codes.</div><button id="rcnew" style="width:100%">Get new codes</button>`);
  let codes = null;
  const ask = () => { sh.q('.sb').innerHTML = `<h3>Recovery codes</h3><div class="note">Confirm your password to get new codes. New codes replace all old codes.</div>${pwField('rcpw', 'Password', 'current-password')}<div class="err" id="er"></div><button id="rcgo" style="width:100%">Get new codes</button>` };
  const show = list => { codes = list; sh.q('.sb').innerHTML = recoveryBlock(list) + '<button id="rcok" style="width:100%;margin-top:.5rem">I saved my codes</button>' };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'rcnew') return ask();
    if (b.id === 'rccopy' && codes) { toast(await copyPlain(recoveryText(codes)) ? 'Codes copied' : 'Couldn’t copy. Select and copy the codes.'); return }
    if (b.id === 'rcdl' && codes) return downloadCodes(codes);
    if (b.id === 'rcok' && codes) return sh.close();
    if (b.id === 'rcgo') {
      const er = sh.q('#er'), pw = sh.q('#rcpw').value; er.textContent = '';
      if (!pw) return er.textContent = 'Enter your password.';
      busy(b, 1, 'Checking…'); sh.lock(true);
      try { const list = await cloud.newRecoveryCodes(pw); if (!Array.isArray(list) || !list.length) throw new Error('Couldn’t make codes. Check your connection and try again.'); show(list); sh.lock(false) }
      catch (x) { sh.lock(false); er.textContent = x.message; busy(b, 0, 'Get new codes') }
    }
  };
}
function forgotSheet() {
  const sh = sheet(`<h3>Reset password</h3><div class="note">Choose how to confirm it’s you.</div><button id="frc" style="width:100%">Use a recovery code</button>${pk.supported() ? '<button class="g" id="fpk" style="width:100%;margin-top:.5rem">Use a passkey</button>' : ''}<button class="r" id="fbk" style="width:100%;margin-top:.4rem;color:var(--acc)">Back to sign in</button>`);
  sh.el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'frc') { sh.close(); setTimeout(recoveryResetSheet, 380) } else if (b.id === 'fpk') { sh.close(); setTimeout(resetSheet, 380) } else if (b.id === 'fbk') { sh.close(); setTimeout(() => authSheet('signin'), 380) } };
}
function recoveryResetSheet() {
  const sh = sheet(`<h3>Reset with a recovery code</h3><div class="note">Enter your username, one saved recovery code and a new password. Each code works once.</div><input id="un" placeholder="Username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20">${pwField('pw', 'New password (8+ characters)', 'new-password')}<input id="rc" placeholder="Recovery code, e.g. ABCDE-FGHJK" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="24"><div class="err" id="er"></div><button id="go" data-nocd style="width:100%">Reset password</button>`);
  sh.el.onclick = async e => {
    if (e.target.id !== 'go') return;
    const b = e.target, u = sh.q('#un').value.trim(), p = sh.q('#pw').value, code = sh.q('#rc').value.trim(), er = sh.q('#er'); er.textContent = '';
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) return er.textContent = 'Enter your username.';
    if (p.length < 8) return er.textContent = 'Use a password with at least 8 characters.';
    if (!code) return er.textContent = 'Enter a recovery code.';
    busy(b, 1, 'Resetting…'); sh.lock(true);
    try { await cloud.recoverAccount(u, code, p); sh.lock(false); sh.close(); toast('Password changed. Sign in with your new password.'); setTimeout(() => authSheet('signin'), 420) }
    catch (x) { sh.lock(false); er.textContent = x.message; busy(b, 0, 'Reset password') }
  };
}
function inviteSheet() {
  if (!referral.isOn()) return;
  if (!cloud.signedIn()) {
    const sh = sheet(`<h3>Invite friends</h3><div class="note">Sign in or create an account to get your invite link and see your rewards.</div><button id="invsu" style="width:100%">Create account</button><button class="g" id="invsi" style="width:100%;margin-top:.5rem">Sign in</button>`);
    sh.el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'invsu') { sh.close(); setTimeout(() => authSheet('signup', { done: () => render() }), 380) } else if (b.id === 'invsi') { sh.close(); setTimeout(() => authSheet('signin'), 380) } };
    return;
  }
  const sh = sheet(`<h3>Invite friends</h3><div class="note">Loading…</div>`, () => { if (tab === 'settings' && !SHARED && document.body.contains(m)) render(); });
  let s = referral.status() || null;
  const THEME_COL = { peach: '#a82e00', cream: '#0d5c5a', ember: '#ff8a4c', sunset: '#ff8fc7', ocean: '#4cc9f0', forest: '#7ee29b' };
  const copy = async text => {
    try { await navigator.clipboard.writeText(text); toast('Link copied'); return true } catch { }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) toast('Link copied'); return ok } catch { return false }
  };
  const draw = () => {
    if (!document.body.contains(sh.el) || !s) return;
    const code = s.code || '', curTheme = referral.currentTheme() || '', unlockedSet = new Set(referral.unlockedThemes().map(t => t.id)), themes = referral.hasThemes(), extra = referral.hasExtraThemes(), card = referral.hasCardStyle();
    const swatches = referral.THEMES.map(t => { const on = unlockedSet.has(t.id); return `<button class="cp${curTheme === t.id ? ' on' : ''}" data-invtheme="${esc(t.id)}"${on ? '' : ' disabled'} style="opacity:${on ? 1 : .5};display:inline-flex;align-items:center;gap:.35rem"><i style="width:.8rem;height:.8rem;border-radius:50%;background:${THEME_COL[t.id] || 'var(--acc)'};border:1px solid var(--line);display:inline-block"></i>${esc(t.name)}</button>` }).join('');
    const tiers = [[1, themes, 'Leaf badge + 3 colour themes'], [2, extra, '3 more colour themes'], [3, card, 'Menu card style'], [5, referral.hasGold(), 'Gold badge']];
    const rewards = tiers.map(([n, ok, text]) => `<div class="row" style="padding:.65rem .85rem;margin-bottom:.4rem"><div class="t"><b>${n} confirmed friend${n === 1 ? '' : 's'}</b><div class="s">${text}</div></div><span style="color:${ok ? 'var(--acc)' : 'var(--mute)'};font-weight:700">${ok ? 'Unlocked' : 'Locked'}</span></div>`).join('');
    const classicCard = `<div style="border:2px solid var(--line);border-radius:1rem;padding:.6rem .75rem;background:var(--accT)"><b style="font-size:.95rem;letter-spacing:-.02em;color:var(--acc)">your week on Prepd</b><div style="margin-top:.35rem;font-size:.8rem;color:var(--mute)">A shared week plan, ready to add.</div></div>`;
    const menuCard = `<div style="border:2px solid var(--line);border-radius:1rem;padding:.6rem .75rem;background:var(--card)"><div style="font-size:.7rem;color:var(--mute);text-transform:uppercase;letter-spacing:.06em">Week plan</div><b style="font-size:.95rem;letter-spacing:-.02em">your week</b><div style="margin-top:.35rem;border-top:1px dashed var(--line);padding-top:.35rem;font-size:.8rem;color:var(--mute)">Mon · Breakfast · Lunch · Dinner</div></div>`;
    const previews = `${extra ? '' : '<div class="s" style="color:var(--mute);font-size:.84rem;margin:.1rem 0 .35rem">Reach 2 confirmed friends to unlock Sunset, Ocean and Forest.</div>'}<div class="chips" style="margin-bottom:.8rem">${swatches}</div><h4>Share card style</h4><div style="display:grid;grid-template-columns:1fr 1fr;gap:.55rem;margin:.2rem 0 .5rem"><div><div class="s" style="color:var(--mute);font-size:.78rem;margin-bottom:.25rem">Classic</div>${classicCard}</div><div style="opacity:${card ? 1 : .5}"><div class="s" style="color:var(--mute);font-size:.78rem;margin-bottom:.25rem">Menu ${card ? '' : '· 3 confirmed friends'}</div>${menuCard}</div></div>${card ? '<div class="s" style="color:var(--mute);font-size:.84rem;margin-bottom:.6rem">Your shared week plan uses the Menu card style.</div>' : ''}`;
    const c = Math.max(0, Math.floor(Number(s.confirmed) || 0));
    const next = tiers.find(([n]) => c < n);
    const nextLine = next ? `<div class="s" style="color:var(--mute);font-size:.86rem;margin:.1rem 0 .7rem">${next[0] - c} more confirmed friend${next[0] - c === 1 ? '' : 's'} to unlock: ${next[2]}.</div>` : '<div class="s" style="color:var(--mute);font-size:.86rem;margin:.1rem 0 .7rem">All rewards unlocked. Thank you!</div>';
    sh.q('.sb').innerHTML = `<h3>Invite friends</h3><div class="note">Share your link. A friend opens your week plan and can make an account to keep it.</div><div class="acct" style="display:block;text-align:center"><div class="code" data-nt>${esc(code)}</div><div data-nt style="color:var(--mute);font-size:.86rem;margin:.1rem 0 .7rem">go-prepd.vercel.app/?invite=${esc(code)}</div><button id="invshare" style="width:100%">Share</button><div style="color:var(--mute);font-size:.8rem;line-height:1.4;margin:.5rem .2rem .8rem">we count an invite when a friend joins and plans a few meals. we store your invite code, the code attached to a new account, a device id for limits, and your count. nothing else.</div><div class="f"><button class="g" id="invcopy">Copy link</button><button class="g" id="invrot">New code</button></div></div><div style="margin:.8rem 0 .2rem"><span class="chip">${esc(String(s.pending ?? 0))} pending check${Number(s.pending) === 1 ? '' : 's'}</span> <span class="chip">${c} confirmed</span></div>${nextLine}<div class="s" style="color:var(--mute);font-size:.86rem;margin-bottom:.9rem">A reward counts when a friend joins and plans 3 meals on 2 different days. We check new accounts for 48 hours, then confirm.</div><h4>Rewards</h4>${rewards}${previews}`;
  };
  const load = async () => {
    let r = null; try { r = await referral.refreshStatus(); } catch { }
    if (!document.body.contains(sh.el)) return;
    if (r) s = r;
    if (!s) { sh.q('.sb').innerHTML = `<h3>Invite friends</h3><div class="err">Couldn’t load your invite details.</div><button id="invretry" style="width:100%">Try again</button>`; return; }
    draw();
  };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'invretry') return load();
    if (b.id === 'invshare') {
      const url = referral.inviteLink(s.code);
      if (navigator.share) { try { await navigator.share({ title: 'Prepd', text: 'Plan your week with me on Prepd.', url }); markInviteShared(); return } catch (x) { if (x && x.name === 'AbortError') return } }
      if (await copy(url)) markInviteShared();
      return;
    }
    if (b.id === 'invcopy') { const ok = await copy(referral.inviteLink(s.code)); if (ok) markInviteShared(); return; }
    if (b.id === 'invrot') {
      if (!await confirmDel(b, 'Tap again for a new code')) return;
      busy(b, 1, 'Making a new code…');
      try { s = await referral.rotateCode(); draw(); toast('New code ready. The old link no longer works.') }
      catch (x) { toast(x.message || 'Couldn’t change the code.'); busy(b, 0, 'New code') }
      return;
    }
    if (b.dataset.invtheme) { if (!referral.unlockedThemes().some(t => t.id === b.dataset.invtheme)) return; referral.setTheme(b.dataset.invtheme); draw(); if (tab === 'settings' && !SHARED) document.querySelectorAll('[data-th]').forEach(x => x.classList.toggle('on', x.dataset.th === (b.dataset.invtheme || ''))) }
  };
  if (s) draw();
  load();
}
async function renderSettings() {
  const g = renderGen;
  head('Settings', KITCHEN ? 'Account, pack sizes and staples' : 'Account and reminders');
  const [rs, pi, gl, sv2, cu, nudE, pst] = await Promise.all([db.recipes.toArray(), db.pantryItems.toArray(), db.groceryList.toArray(), db.appSettings.get('staples'), cuisines(), db.appSettings.get(INVITE_NUDGE_KEY), push.status()]);
  if (g !== renderGen) return;
  const nudSt = normalizeInviteNudge(nudE?.value);
  const staples = sv2?.value || [], seen = new Map();
  for (const i of [...rs.flatMap(r => r.ingredients), ...pi, ...gl]) { const n = (i.name || '').toLowerCase(); if (n && !seen.has(n)) seen.set(n, i.unit || 'g') }
  const names = [...seen.keys()].filter(n => !isStaple({ name: n })).sort(), note = t => `<div style="color:var(--mute);font-size:.88rem;margin:.1rem 0 .6rem">${t}</div>`;
  const dd = habits.daysSinceCheckin();
  const remTime = push.time();
  const remToggle = pst === 'off' || pst === 'on' ? `<label class="tog"><div><b>Reminders</b><div class="s">Up to three times a week, on your usual days. Skipped if you already planned.</div></div><input type="checkbox" class="sw" id="pushtg" ${pst === 'on' ? 'checked' : ''}></label>${pst === 'on' ? `<div class="tog"><div><b>Reminder time</b><div class="s">Language follows your app language.</div></div><input type="time" id="remtime" step="300" value="${esc(remTime)}" aria-label="Reminder time" style="width:auto;margin:0;min-height:2.4rem"></div>` : ''}` : pst === 'blocked' ? '<div class="s" style="color:var(--mute);margin-bottom:.6rem">Notifications are blocked in your browser settings.</div>' : pst === 'unsupported' ? '<div class="s" style="color:var(--mute);margin-bottom:.6rem">Notifications aren’t available here. On iPhone, add Prepd to your Home Screen first.</div>' : '';
  const remHtml = `<div class="acct"><div class="av">${ic('calendar', 22)}</div><div class="t"><b>${esc(dayLabel(habits.usualDays()))}</b><div class="s">Days you usually plan and shop. Starts with weekends, then follows what you do.</div></div></div><div class="collapsible kw ${KITCHEN ? '' : 'shut'}"><div><div class="acct"><div class="av">${ic('basket', 22)}</div><div class="t"><b>Pantry check</b><div class="s">${dd === null ? 'Not done yet' : `Last checked ${dd} day${dd === 1 ? '' : 's'} ago`}</div></div><button class="g" id="ckn">Check now</button></div></div></div>${remToggle}`;
  const gold = referral.isOn() && referral.hasGold();
  const acctTop = !cloud.enabled ? `<div class="acct"><div class="av">${ic('cloud', 22)}</div><div class="t"><b>Backup isn’t set up</b><div class="s">Your data is saved on this device only.</div></div></div>`
    : cloud.signedIn() ? `<div class="acct"><div class="av${gold ? ' gold' : ''}">${esc((who()[0] || '?').toUpperCase())}</div><div class="t"><b>@<span data-nt>${esc(who())}</span>${referral.isOn() && referral.hasLeaf() ? ` <span role="img" title="${gold ? 'Gold badge' : 'Leaf badge'}" aria-label="${gold ? 'Gold badge' : 'Leaf badge'}" class="leaf${gold ? ' gold' : ''}" style="display:inline-flex;vertical-align:-.15em;color:${gold ? '#d9a400' : 'var(--ok)'}">${leafBadge(17)}</span>` : ''}</b><div class="s">${cloud.getError() ? `<span style="color:var(--warn)">${esc(cloud.getError())}</span>` : esc(syncStateLine())}</div></div></div><div id="pkrow"></div>${syncNoticeHtml()}<button class="row" id="rcvbtn"><span class="em sm">${ic('key', 22)}</span><div class="t"><b>Recovery codes</b><div class="s">Save codes to reset your password if you forget it</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`
      : `<div class="acct"><div class="av">${ic('cloud', 22)}</div><div class="t"><b>You’re not signed in</b><div class="s">${cloud.getError() ? `<span style="color:var(--warn)">${esc(cloud.getError())}</span>` : 'Make an account to back up your data and use it on other devices.'}</div></div></div><div class="f"><button id="su">Create account</button><button class="g" id="si">Sign in</button></div>${cloud.getError() ? '<div class="note" style="color:var(--warn);margin-top:.5rem">Sign in again to keep syncing your data.</div>' : ''}`;
  const acctActions = cloud.signedIn() ? '<h4>Account actions</h4><div class="f"><button class="g" id="so">Sign out</button><button class="r" id="da">Delete account</button></div>' : '';
  const dataHtml = `<h4>Your data</h4>${note('Your data is yours. Download a copy of your meal plan and pantry, or restore a Prepd export.')}<div class="f" style="margin-bottom:.6rem"><button class="g" id="exptxt" style="flex:1">Export text</button><button class="g" id="expcsv" style="flex:1">Export CSV</button></div><div class="f" style="margin-bottom:.6rem"><button class="g" id="expics" style="flex:1">Export calendar</button><button class="g" id="impbtn" style="flex:1">Import</button></div><input id="impfile" type="file" accept=".txt,.csv,text/plain,text/csv" hidden>`;
  const featCard = `<div class="feat"><span class="fem">${ic('basket', 26)}</span><div class="t"><b>Pantry &amp; recipes</b><div class="s" id="fsub">${KITCHEN ? 'Pantry, recipe search and a grocery list built from your meals.' : 'A plain meal plan and shopping list. Your pantry and recipes are kept.'}</div></div><input type="checkbox" class="sw" id="kitchen" ${KITCHEN ? 'checked' : ''} aria-label="Pantry and recipes"></div>`;
  const rcpRow = `<button class="row" id="rcps"><span class="em sm">${ic('list', 22)}</span><div class="t"><b>Recipes</b><div class="s">Open or plan a saved recipe</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`;
  const instRow = standalone() ? '' : `<button class="row" id="inst"><span class="em sm">${ic('phone', 22)}</span><div class="t"><b>Install Prepd</b><div class="s">Add it to your home screen</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`;
  const lgRows = Object.keys(LGT).map(k => `<button class="row" data-lg="${k}"><div class="t"><b>${LGT[k]}</b></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`).join('');
  const dxChips = () => { const d = diet.get(); return diet.PRESETS.filter(([k]) => d.p.includes(k)).map(([k, l]) => `<span class="chip">${l}<button data-dpx="${k}" aria-label="Remove ${l}">✕</button></span>`).join('') + d.c.map((x, i) => `<span class="chip">${esc(x.w)}${x.a ? ` <span class="chev" aria-hidden="true">→</span> ${esc(x.a)}` : ''}<button data-dx="${i}" aria-label="Remove ${esc(x.w)}">✕</button></span>`).join('') };
  const groceryHtml = `<label class="tog"><div><b>Group grocery list by store section</b><div class="s">Show section headings like Produce, Dairy and Frozen. Turn off to see items in plain list order.</div></div><input type="checkbox" class="sw" id="ggroup" ${GROUP_GROCERY ? 'checked' : ''} aria-label="Group grocery list by store section"></label>`;
  const dietHtml = `<h4>Dietary preferences</h4>${note('Surprise me skips recipes that break these, and every meal you add is checked. Likely matches and “may contain” items are flagged too, with swaps. Matching is by ingredient name, so always check labels if you have an allergy.')}<div id="dxl" style="margin-bottom:.4rem">${dxChips()}</div><div id="dxc"></div><label class="tog"><div><b>Strict mode</b><div class="s">On: nothing flagged or uncertain can be planned, and Surprise me only shows clean recipes. Off: flagged ingredients are shown with swaps and you can still add the meal.</div></div><input type="checkbox" class="sw" id="dxs" ${diet.get().s ? 'checked' : ''}></label>`;
  const langHtml = `<h4>Language</h4>${note('The app uses this language. It starts as your device language.')}<div class="acct"><div class="av">${ic('globe', 22)}</div><div class="t"><b data-nt>${esc(langName(curLang()))}</b><div class="s">${isAuto() ? 'Device language' : 'Chosen by you'}</div></div>${isAuto() ? '' : '<button class="g" id="lgauto">Use device</button>'}</div><div id="lgc"></div>`;
  const inviteRow = referral.isOn() ? `<button class="row" id="invitebtn"><span class="em sm">${ic('mail', 22)}</span><div class="t"><b>Invite friends</b><div class="s">Share your week plan and see your rewards</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>` : '';
  const unlocked = referral.isOn() ? referral.unlockedThemes() : [];
  const themeHtml = unlocked.length ? `<h4>Colour theme</h4>${note('Themes from confirmed invites. Your choice stays on this device.')}<div class="chips" style="margin-bottom:1rem">${[{ id: '', name: 'Default' }, ...unlocked].map(t => `<button class="cp${(referral.currentTheme() || '') === t.id ? ' on' : ''}" data-th="${esc(t.id)}">${esc(t.name)}</button>`).join('')}</div>` : '';
  const kitchenHtml = `<div class="collapsible kw ${KITCHEN ? '' : 'shut'}"><div><details class="fold" id="pk" ${packsOpen ? 'open' : ''}><summary>Pack sizes <span class="s" style="font-weight:500">${names.length} item${names.length === 1 ? '' : 's'}</span></summary>${note('Grocery lists round up to whole packs. Tap an item to set the size you buy.')}` +
    (names.length ? names.map(n => {
      const p = pkgFor({ name: n, unit: seen.get(n) });
      return `<button class="row" data-p="${esc(n)}"><div class="t"><b>${esc(n)}</b><div class="s">${p ? `1 ${esc(p.n)} = ${sizeText(p.size, p.unit)}${p.custom ? ' · yours' : ''}` : 'Bought by count · tap to set a pack'}</div></div><span class="chev" style="color:var(--mute)" aria-hidden="true">›</span></button>`
    }).join('')
      : empty('basket', 'No ingredients yet', 'Add a meal and its ingredients show up here.')) +
    `<button class="g" data-p="" style="width:100%;margin:.2rem 0 .8rem">+ Other item</button></details><h4>Always-available staples</h4>${note('Never added to Grocery or taken from the pantry. Separate several with commas.')}<div><span class="chip">water</span><span class="chip">ice</span>${staples.map(x => `<span class="chip">${esc(x)}<button data-rs="${esc(x)}" aria-label="Remove ${esc(x)}">✕</button></span>`).join('')}</div><div class="f" style="margin:.4rem 0 1rem"><input id="st" aria-label="Add staples" placeholder="e.g. salt, cooking oil" maxlength="200" style="margin:0"><button id="addst" style="flex:none">Add</button></div></div></div>`;
  const inviteSection = referral.isOn() ? `<h4>Invite friends</h4>${inviteRow}<label class="tog"><div><b>Invite reminder</b><div class="s">Ask me to invite friends when I open the app.</div></div><input type="checkbox" class="sw" id="invnud" ${nudSt.disabled ? '' : 'checked'}></label>` : '';
  const familyHtml = `<h4>Family &amp; sharing</h4><div class="f" style="margin-bottom:.6rem"><button class="g" id="fambtn" style="width:100%">Prepd Family</button></div>`;
  const cuisinesHtml = `<h4>Surprise me cuisines</h4>${note('Surprise me picks from these. None selected means any cuisine.')}<div class="chips" style="margin-bottom:1rem">${CUIS.map(([k, l]) => `<button class="cp${cu.includes(k) ? ' on' : ''}" data-cu="${k}">${l}</button>`).join('')}</div>`;
  const sourcesHtml = `<h4>Custom recipe sources</h4>${note('Domains you add here are searched first when looking up recipes. One per line or comma-separated (e.g. seriouseats.com).')}<div class="f" style="margin:.4rem 0 1rem"><input id="csrc" aria-label="Add recipe source" placeholder="e.g. seriouseats.com" maxlength="120" style="margin:0"><button id="addsrc" style="flex:none">Add</button></div><div id="csrcl" style="margin-bottom:1rem"></div>`;
  m.innerHTML =
    '<h4>Account</h4>' + acctTop +
    featCard +
    inviteSection +
    '<h4>Reminders</h4>' + remHtml +
    rcpRow +
    kitchenHtml +
    groceryHtml +
    dietHtml +
    langHtml +
    familyHtml +
    cuisinesHtml +
    sourcesHtml +
    themeHtml +
    instRow +
    acctActions +
    dataHtml +
    '<h4>Legal</h4>' + lgRows;
  if (cloud.signedIn() && pk.supported()) pkRefresh();
  const rewardSig = () => referral.isOn() ? [referral.hasLeaf(), referral.hasGold(), referral.unlockedThemes().map(t => t.id).join(','), referral.currentTheme()].join('|') : '';
  const rewardBefore = rewardSig();
  if (referral.isOn() && cloud.signedIn()) {
    let retries = 0;
    const applyRewards = () => {
      if (g !== renderGen || tab !== 'settings' || SHARED || !document.body.contains(m)) return;
      if (sheetStack.length) { if (++retries <= 20) setTimeout(applyRewards, 400); return; }
      if (rewardSig() !== rewardBefore) render();
    };
    referral.refreshStatus().then(applyRewards).catch(() => { });
  }
  $('#pk').ontoggle = e => { packsOpen = e.target.open };
  const drawDx = () => { const l = $('#dxl'); if (l) l.innerHTML = dxChips() };
  combo($('#lgc'), { ph: 'Search languages', opts: () => LANGS.map(l => ({ v: l.c, l: l.n, s: l.e, k: l.e })), pick: c => { if (c === curLang()) return toast('Already using ' + langName(c)); setLang(c); location.reload() }, none: q => `<div class="err">No language matches “${esc(q)}”. Available languages: ${LANGS.map(l => esc(l.e)).join(', ')}.</div>` });
  const drawSrc = async () => { const el = $('#csrcl'); if (!el) return; const list = CSRC || (CSRC = (await db.appSettings.get('customSources'))?.value || []); el.innerHTML = list.length ? list.map(s => `<span class="chip">${esc(s)}<button data-rsrc="${esc(s)}" aria-label="Remove ${esc(s)}">✕</button></span>`).join('') : '<div class="s" style="color:var(--mute)">No custom sources yet.</div>' };
  drawSrc();
  combo($('#dxc'), { ph: 'Diet or ingredient, e.g. mushrooms > tofu', opts: () => diet.PRESETS.filter(([k]) => !diet.get().p.includes(k)).map(([k, l]) => ({ v: k, l, s: 'Diet', k: diet.ALIAS[k] || '' })), pick: async k => { const c = diet.get(); diet.setDiet({ ...c, p: [...c.p, k] }); await saveSet('diet', diet.get()); drawDx() }, tail: q => `<button type="button" class="sgr" data-add="1"><b>Avoid “${esc(q)}”</b><span>Add to my list</span></button>`, add: async q => { const [w, a] = q.split('>').map(x => clean(x, 40).toLowerCase()), cur = diet.get(); if (!w) return; if (cur.c.some(x => x.w === w)) return toast('Already on your list'); if (cur.c.length >= 30) return toast('You can add up to 30'); diet.setDiet({ ...cur, c: [...cur.c, { w, a: a || '' }] }); await saveSet('diet', diet.get()); drawDx() } });
  $('#dxs').onchange = async e => { diet.setDiet({ ...diet.get(), s: e.target.checked ? 1 : 0 }); await saveSet('diet', diet.get()) };
  $('#ggroup').onchange = async e => {
    GROUP_GROCERY = e.target.checked;
    await saveSet('groceryGroup', GROUP_GROCERY);
    syncSoon();
    toast(GROUP_GROCERY ? 'Section headings on' : 'Plain list order on');
  };
  $('#kitchen').onchange = async e => {
    const on = e.target.checked; await setKitchen(on);
    document.querySelectorAll('.kw').forEach(x => x.classList.toggle('shut', !on));
    $('#fsub').textContent = on ? 'Pantry, recipe search and a grocery list built from your meals.' : 'A plain meal plan and shopping list. Your pantry and recipes are kept.';
    head('Settings', on ? 'Account, pack sizes and staples' : 'Account and reminders'); drawNav();
    toast(on ? 'Pantry & recipes on' : 'Simple planner on. Your pantry is kept.');
  };
  const nud = $('#invnud');
  if (nud) nud.onchange = e => {
    updateInviteNudge(s => setDisabledInviteNudge(s, !e.target.checked)).catch(() => { });
  };
  const pt = $('#pushtg'); if (pt) pt.onchange = async e => {
    const on = e.target.checked;
    try { on ? await push.enable() : await push.disable(); toast(on ? 'Reminders on' : 'Reminders off'); if (tab === 'settings') render() } catch (x) { e.target.checked = !on; toast(x.message) }
  };
  const rt = $('#remtime'); if (rt) rt.onchange = async e => {
    const ok = await push.setTime(e.target.value);
    toast(ok ? 'Reminder time saved' : 'Pick a valid time.');
  };
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'invitebtn') return inviteSheet();
    if (b.id === 'fambtn') return familySheet();
    if (b.id === 'exptxt' || b.id === 'expcsv' || b.id === 'expics') {
      const [rs, ps, pi] = await Promise.all([db.recipes.toArray(), db.mealPlans.toArray(), db.pantryItems.toArray()]);
      const data = collectExportData({ recipes: rs, mealPlans: ps, pantryItems: pi, exportedAt: new Date().toISOString() });
      const d = today();
      if (b.id === 'exptxt') downloadFile(suggestedName('txt', d), exportText(data), 'text/plain;charset=utf-8');
      else if (b.id === 'expcsv') downloadFile(suggestedName('csv', d), exportCSV(data), 'text/csv;charset=utf-8');
      else downloadFile(suggestedName('ics', d), exportICS(data), 'text/calendar;charset=utf-8');
      return;
    }
    if (b.id === 'impbtn') { const f = $('#impfile'); if (f) { f.value = ''; f.click() } return; }
    if (b.id === 'addsrc') {
      const add = $('#csrc').value.split(',').map(x => x.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0]).filter(x => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x));
      if (!add.length) return toast('Enter a valid domain, like seriouseats.com');
      const cur = CSRC || (await db.appSettings.get('customSources'))?.value || [];
      CSRC = [...new Set([...add, ...cur])].slice(0, 20);
      await saveSet('customSources', CSRC);
      $('#csrc').value = ''; drawSrc(); toast('Recipe source added'); return
    }
    if (d.rsrc) { const cur = CSRC || (await db.appSettings.get('customSources'))?.value || []; CSRC = cur.filter(x => x !== d.rsrc); await saveSet('customSources', CSRC); drawSrc(); return }
    if (b.id === 'inst') return installSheet();
    if (b.id === 'rcps') return recipesSheet();
    if (d.lg) return legalSheet(d.lg);
    if (d.th !== undefined) { referral.setTheme(d.th || ''); document.querySelectorAll('[data-th]').forEach(x => x.classList.toggle('on', x.dataset.th === (d.th || ''))); return }
    if (d.cu) { const cur = await cuisines(), n = cur.includes(d.cu) ? cur.filter(x => x !== d.cu) : [...cur, d.cu]; await saveSet('cuisines', n); b.classList.toggle('on'); return }
    if (d.dpx) { const cur = diet.get(); diet.setDiet({ ...cur, p: cur.p.filter(x => x !== d.dpx) }); await saveSet('diet', diet.get()); drawDx(); return }
    if (b.id === 'lgauto') { clearLang(); location.reload(); return }
    if (d.dx !== undefined) { const cur = diet.get(); diet.setDiet({ ...cur, c: cur.c.filter((_, i) => i !== +d.dx) }); await saveSet('diet', diet.get()); drawDx(); return }
    if ('p' in d) packSheet(d.p);
    if (b.id === 'ckn') checkinSheet();
    if (b.id === 'pkadd') {
      const pksh = sheet(`<h3>Add a passkey</h3><div class="note">Enter your password to confirm it’s you.</div><input id="pkpw" type="password" placeholder="Current password" aria-label="Current password" autocomplete="current-password"><div class="err" id="er"></div><button id="pkgo" style="width:100%">Continue</button>`);
      pksh.el.onclick = async ev => {
        const x = ev.target.closest('button'); if (!x || x.id !== 'pkgo') return;
        const pw = pksh.q('#pkpw').value, er = pksh.q('#er'); er.textContent = '';
        if (!pw) return er.textContent = 'Enter your password.';
        busy(x, 1, 'Waiting…'); pksh.lock(true);
        try { await pk.register(undefined, pw); pksh.lock(false); pksh.close(); toast('Passkey added') }
        catch (err) { pksh.lock(false); er.textContent = err.message || 'Couldn’t add the passkey.'; busy(x, 0, 'Continue') }
        await pkRefresh();
      };
      return;
    }
    if (d.pkid && await confirmDel(b)) { busy(b, 1, 'Removing…'); try { await pk.remove(d.pkid); toast('Passkey removed') } catch (x) { toast(x.message) } await pkRefresh() }
    if (b.id === 'syncnow') { busy(b, 1, 'Syncing…'); const r = await syncNow(); render(); toast(syncToast(r)); return }
    if (b.id === 'ackconf') { cloud.clearConflicts(); render(); return }
    if (b.id === 'su') authSheet('signup', { done: () => render() });
    if (b.id === 'si') authSheet('signin');
    if (b.id === 'so') { const ok = await cloud.signOut(); referral.reset(); toast(ok ? 'Signed out. Local data was removed from this device.' : 'Signed out on this device and local data was removed. The server could not be reached, so the old session was not revoked and will end on its own.'); render() }
    if (b.id === 'rcvbtn') return recoverySheet();
    if (b.id === 'da') deleteFlow();
    if (d.rs) { await saveSet('staples', staples.filter(x => x !== d.rs)); await loadPrefs(); render(); syncSoon() }
    if (b.id === 'addst') {
      const add = $('#st').value.split(',').map(x => clean(x, 40).toLowerCase()).filter(Boolean); if (!add.length) return;
      await saveSet('staples', [...new Set([...staples, ...add])]); await loadPrefs();
      const gl2 = await db.groceryList.toArray(); await db.groceryList.bulkDelete(gl2.filter(g => add.includes(g.name.toLowerCase())).map(g => g.id)); render(); syncSoon()
    }
  };
  const impFile = $('#impfile');
  if (impFile) impFile.onchange = async () => {
    const f = impFile.files && impFile.files[0]; if (!f) return;
    try {
      const data = parseExport(await readImportFile(f));
      const r = await applyImport(db, data, { parse: parseIngredients });
      render(); syncSoon();
      toast(`Restored ${r.meals} meals and ${r.pantry} pantry items.`);
    } catch { toast('Couldn’t read that file. Choose a Prepd export as text or CSV.'); }
  };
}
function resetSheet() {
  const sh = sheet(`<h3>Reset password</h3><div class="note">Confirm with a passkey you set up on your account, then choose a new password.</div><input id="un" placeholder="Username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20">${pwField('pw', 'New password (8+ characters)', 'new-password')}<div class="err" id="er">${pk.supported() ? '' : 'This browser doesn’t support passkeys.'}</div><button id="go" style="width:100%">Continue with passkey</button>`);
  sh.el.onclick = async e => {
    if (e.target.id !== 'go') return;
    const b = e.target, u = sh.q('#un').value.trim(), p = sh.q('#pw').value, er = sh.q('#er'); er.textContent = '';
    if (!pk.supported()) return er.textContent = 'This browser doesn’t support passkeys.';
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) return er.textContent = 'Enter your username.';
    if (p.length < 8) return er.textContent = 'Use a password with at least 8 characters.';
    busy(b, 1, 'Waiting for passkey…'); sh.lock(true);
    try { await pk.reset(u, p); sh.lock(false); sh.close(); toast('Password changed. Old recovery codes were removed. Sign in with your new password.'); setTimeout(() => authSheet('signin'), 420) }
    catch (x) { sh.lock(false); er.textContent = x.message; busy(b, 0, 'Continue with passkey') }
  };
}
function authSheet(mode = 'signup', opts = {}) {
  let md = mode, pending = null, restored = false, LD = '', gone = false, working = false;
  legal().then(x => { LD = x.LEGAL.date }).catch(() => { });
  const PKL = 'Sign in with passkey', sm = 'color:var(--mute);font-size:.88rem';
  const html = () => { const kp = !!opts.keep && md === 'signup'; return `<h3>${kp ? 'Keep your pantry, it takes 10 seconds' : md === 'signup' ? 'Create your account' : 'Welcome back'}</h3><div class="note">${kp ? 'Pick a name and password. Your pantry, meals and list are backed up and stay with you.' : md === 'signup' ? 'Choose a username and password. Your data is backed up to this account.' : 'Sign in to load your data on this device.'}</div><input id="un" placeholder="Username${md === 'signin' ? ' (optional with a passkey)' : ''}" aria-label="Username" autocomplete="username webauthn" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20"><div class="uh" id="uh"></div>${pwField('pw', 'Password' + (md === 'signup' ? ' (8+ characters)' : ''), md === 'signup' ? 'new-password' : 'current-password')}${md === 'signup' ? `<label class="tog"><div style="${sm}">I’m 13 or older.</div><input type="checkbox" class="sw" id="a13"></label><label class="tog"><div style="${sm}">I agree to the <a href="#" data-lg="terms" style="color:var(--acc)">Terms</a>, <a href="#" data-lg="privacy" style="color:var(--acc)">Privacy Policy</a> and <a href="#" data-lg="cookies" style="color:var(--acc)">Cookie Policy</a>.</div><input type="checkbox" class="sw" id="ag"></label>` : ''}<div class="err" id="er"></div>${md === 'signin' && !opts.fresh ? '<div style="color:var(--mute);font-size:.86rem;margin-bottom:.8rem">Signing in merges the data on this device with your account’s data.</div>' : ''}<button id="go" style="width:100%">${md === 'signup' ? (kp ? 'Keep my pantry' : 'Create account') : 'Sign in'}</button>${md === 'signin' && pk.supported() ? `<button class="g" id="pkl" style="width:100%;margin-top:.5rem">${PKL}</button>` : ''}<button class="r" id="sw" style="width:100%;margin-top:.4rem;color:var(--acc)">${md === 'signup' ? 'I already have an account' : 'Create a new account'}</button>${md === 'signin' ? '<button class="r" id="fg" style="width:100%;color:var(--mute)">Forgot password?</button>' : ''}${kp ? '<button class="r" id="snp" style="width:100%;margin-top:.2rem;color:var(--mute)">Not now</button>' : ''}` };
  const sh = sheet(html(), () => { gone = true; const f = pending; pending = null; f && f() }); let t;
  const offer = () => { sh.q('.sb').innerHTML = `<h3>Add a passkey</h3><div class="note">Use your fingerprint or Face ID to sign in, or to reset your password if you forget it. You can skip this and add one later in Settings.</div><input id="pkpw" type="password" placeholder="Your password" aria-label="Your password" autocomplete="current-password"><div class="err" id="pker"></div><button id="pks" style="width:100%">Set up passkey</button><button class="r" id="pkn" style="width:100%;margin-top:.4rem;color:var(--acc)">Not now</button>` };
  const after = () => { const f = pending; pending = null; sh.close(); f && f() };
  const complete = async (as = md) => {
    sh.lock(true);
    let codes = [];
    if (as === 'signup') {
      await saveSet('consent', { v: LD, at: Date.now(), age13: true });
      let refSrc = 'direct';
      try { refSrc = String(localStorage.getItem('prepd_ref') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'direct'; localStorage.removeItem('prepd_ref') } catch { }
      try { window.va?.('event', { name: 'signup', data: { source: refSrc } }) } catch { }
      const r = await cloud.sync();
      try { await push.claim() } catch { }
      if (referral.isOn()) { try { await referral.refreshStatus() } catch { } }
      toast(r === 'err' ? `Account created, but the first backup failed: ${cloud.getError() || 'check your connection'}` : `Welcome, ${cloud.username()}`);
    } else {
      const res = await cloud.sync();
      restored = res === 'pulled';
      if (restored) await loadPrefs();
      try { await push.claim() } catch { }
      if (referral.isOn()) { try { await referral.refreshStatus() } catch { } }
      toast(res === 'err' ? `Signed in, but sync failed: ${cloud.getError() || 'check your connection'}` : restored ? 'Welcome back. Data restored' : 'Welcome back');
    }
    await db.appSettings.put({ key: 'onboarded', value: true }); try { localStorage.setItem('prepd_onboarded', '1') } catch { } markNotice();
    let finished = false;
    const fin = () => {
      if (finished) return; finished = true;
      if (opts.done) opts.done(as, restored); else if (restored) setTimeout(() => location.reload(), 500); else render();
    };
    const nextStep = () => {
      working = false;
      if (!gone && as === 'signup' && pk.supported()) { pending = fin; offer() }
      else { pending = null; sh.close(); fin() }
    };
    if (as === 'signup' && !gone) { const list = cloud.takeRecoveryCodes(); codes = Array.isArray(list) ? list : []; }
    sh.lock(false);
    if (codes.length && !gone) {
      pending = fin;
      sh.q('.sb').innerHTML = recoveryBlock(codes) + '<button id="rcok" style="width:100%;margin-top:.5rem">I saved my codes</button>';
      wireRecovery(codes, sh.q('.sb'), () => { pending = null; nextStep(); });
      return;
    }
    pending = fin;
    if (!gone) nextStep(); else pending = null;
  };
  sh.el.oninput = e => {
    if (e.target.id !== 'un' || md !== 'signup') return;
    clearTimeout(t); const v = e.target.value.trim(), uh = sh.q('#uh');
    if (!v) { uh.textContent = ''; return }
    if (!/^[A-Za-z0-9_]{3,20}$/.test(v)) { uh.textContent = '3–20 letters, numbers or underscores'; uh.className = 'uh bad'; return }
    uh.textContent = 'Checking…'; uh.className = 'uh';
    t = setTimeout(async () => {
      const f = await cloud.usernameFree(v); if (sh.q('#un')?.value.trim() !== v) return;
      uh.textContent = f === null ? '' : f ? '✓ Available' : '✗ Already taken'; uh.className = 'uh ' + (f === null ? '' : f ? 'ok' : 'bad')
    }, 350);
  };
  sh.el.onclick = async e => {
    const lg = e.target.closest('[data-lg]'); if (lg) { e.preventDefault(); legalSheet(lg.dataset.lg); return }
    const b = e.target.closest('button'); if (!b || working) return;
    if (b.id === 'pkn') return after();
    if (b.id === 'snp') { sh.close(); opts.notNow && opts.notNow(); return }
    if (b.id === 'pks') {
      const pw = (sh.q('#pkpw')?.value || ''), er = sh.q('#pker'); if (er) er.textContent = '';
      if (!pw) { if (er) er.textContent = 'Enter your password.'; return }
      busy(b, 1, 'Waiting…'); try { await pk.register(undefined, pw); toast('Passkey set up') } catch (x) { if (er) er.textContent = x.message || 'Couldn’t set up the passkey.'; busy(b, 0, 'Set up passkey'); return } return after()
    }
    if (b.id === 'fg') { sh.close(); setTimeout(forgotSheet, 380); return }
    if (b.id === 'sw') { md = md === 'signup' ? 'signin' : 'signup'; sh.q('.sb').innerHTML = html(); return }
    if (b.id === 'pkl') {
      const u = sh.q('#un').value.trim(), er = sh.q('#er'); er.textContent = ''; working = true; sh.lock(true); busy(b, 1, 'Waiting for passkey…');
      try { await cloud.signInWithToken(await pk.login(u)); await complete() }
      catch (x) { working = false; sh.lock(false); er.textContent = x.message; busy(b, 0, PKL) }
      return
    }
    if (b.id !== 'go') return;
    const u = sh.q('#un').value.trim(), p = sh.q('#pw').value, er = sh.q('#er'); er.textContent = '';
    if (!u || !p) return er.textContent = 'Enter a username and password.';
    if (md === 'signup') {
      if (!sh.q('#a13')?.checked) return er.textContent = 'You must be 13 or older to create an account.';
      if (!sh.q('#ag')?.checked) return er.textContent = 'Agree to the Terms, Privacy Policy and Cookie Policy to create an account.';
    }
    const as = md;
    working = true; sh.lock(true); busy(b, 1, as === 'signup' ? 'Creating…' : 'Signing in…');
    try {
      if (as === 'signup') {
        if (!LD) { try { LD = (await legal()).LEGAL.date } catch { throw new Error('Couldn’t load the Terms. Check your connection and try again.') } }
        await cloud.signUp(u, p, { age13: true, agree: true, v: LD, invite: referral.isOn() ? (referral.inviteCodes ? referral.inviteCodes() : referral.firstInviteCode()) : '', device: referral.isOn() ? referral.deviceId() : '' });
      } else await cloud.signIn(u, p);
      await complete(as);
    } catch (x) { working = false; sh.lock(false); er.textContent = x.message; busy(b, 0, as === 'signup' ? 'Create account' : 'Sign in') }
  };
}
async function deleteFlow() {
  const sh = sheet(`<h3>Delete account</h3><div class="note">This permanently deletes <b>@${esc(who())}</b>, its cloud backup, and the data on this device.</div>${pwField('dp', 'Confirm your password', 'current-password')}<div class="err" id="er"></div><button class="danger" id="d1" style="width:100%">Continue</button>`);
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.id !== 'd1') return;
    const pw = sh.q('#dp').value, er = sh.q('#er'); er.textContent = '';
    if (!pw) return er.textContent = 'Enter your password.';
    busy(b, 1, 'Checking…');
    try { await cloud.verifyPassword(pw) } catch (x) { er.textContent = x.message; return busy(b, 0, 'Continue') }
    sh.close();
    setTimeout(() => {
      const s2 = sheet(`<h3>Are you sure?</h3><div class="note">This can’t be undone. Type <b>DELETE</b> to confirm.</div><input id="cf" placeholder="DELETE" aria-label="Type DELETE" autocapitalize="characters" autocomplete="off" maxlength="10"><div class="err" id="er"></div><button class="danger" id="d2" style="width:100%">Delete account for good</button><button class="g" id="no" style="width:100%;margin-top:.5rem">Keep my account</button>`);
      s2.el.onclick = async ev => {
        const x = ev.target.closest('button'); if (!x) return;
        if (x.id === 'no') return s2.close();
        if (x.id !== 'd2') return;
        if (s2.q('#cf').value.trim() !== 'DELETE') return s2.q('#er').textContent = 'Type DELETE to confirm.';
        busy(x, 1, 'Deleting…');
        try { await cloud.deleteAccount(pw); referral.reset(); s2.close(); toast('Account deleted'); render() }
        catch (err) { s2.q('#er').textContent = err.message; busy(x, 0, 'Delete account for good') }
      };
    }, 420);
  };
}
const SP_KEY = 'prepd_saveprompt', SP_WAIT_MS = 14 * 864e5;
const spRead = () => { try { const v = JSON.parse(localStorage.getItem(SP_KEY) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } };
const spWrite = v => { try { localStorage.setItem(SP_KEY, JSON.stringify(v)) } catch { } };
async function maybeSavePrompt() {
  if (!cloud.enabled || cloud.signedIn()) return;
  const s = spRead(), now = Date.now(), last = Math.max(+s.shownAt || 0, +s.dismissedAt || 0);
  if (last && now - last < SP_WAIT_MS) return;
  if (sheetStack.length) return;
  spWrite({ ...s, shownAt: now });
  authSheet('signup', { keep: true, done: () => { try { render() } catch { } }, notNow: () => spWrite({ ...spRead(), dismissedAt: Date.now() }) });
}
async function welcome() {
  const bootL = curLang();
  let cat0 = null;
  if (bootL !== 'en') { try { const r = await fetch(`lang/${bootL}.json`); cat0 = r.ok ? await r.json() : null } catch { cat0 = null } }
  return new Promise(res => {
    let full = true, pref = 'none', lang = bootL, cat = cat0, i = 0;
    const N = 4, lastSlide = 4;
    const loadCat = async c => {
      if (c === 'en') { cat = null; return }
      try { const r = await fetch(`lang/${c}.json`); cat = r.ok ? await r.json() : null } catch { cat = null }
    };
    const T = s => cat ? catalogText(cat, s) : s;
    const el = document.createElement('div'); el.className = 'wel';
    document.body.append(el);
    const prompts = [['none', 'No preference'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['halal', 'Halal'], ['no_pork', 'No pork'], ['gluten_free', 'Gluten-free']];
    const wrow = (ico, nm, sub) => `<div class="row"><span class="em sm">${ic(ico, 22)}</span><div class="t"><b>${esc(nm)}</b><div class="s">${esc(sub)}</div></div></div>`;
    const slides = () => [
      `<div class="wslide"><div class="wmk">${wrow('plate', T('Can make now'), T('Dishes whose ingredients are all in your pantry.'))}${wrow('cart', T('Missing something'), T('Dishes that need a few items, with the exact gap.'))}</div><h2>${T('What can I cook now?')}</h2><p>${T('Open Cook now to see dishes your pantry can make tonight.')}</p></div>`,
      `<div class="wslide"><div class="wmk">${wrow('plate', T('I ate this'), T('Logs the meal and takes its ingredients off your pantry.'))}${wrow('basket', T('Pantry'), T('Shows the real amount you have left.'))}${wrow('cart', T('Grocery'), T('Adds the missing amount in whole packs.'))}</div><h2>${T('Your pantry keeps count')}</h2><p>${T('Tap “I ate this” on a meal and the pantry drops. Grocery adds the gap in whole packs.')}</p></div>`,
      `<div class="wslide"><div class="wmk">${wrow('sun', T('Day'), T('Plan breakfast, lunch and dinner for any day.'))}${wrow('calendar', T('Week'), T('See the whole week at a glance.'))}</div><h2>${T('Your week, planned')}</h2><p>${T('Breakfast, lunch and dinner on a clean week plan.')}</p></div>`,
      `<div class="wslide"><div class="wmk">${wrow('clock', T('Timer · 10:00'), T('Steps with a time get a timer button.'))}${wrow('list', T('Low-touch cook mode'), T('One step at a time in large text.'))}</div><h2>${T('Cook with timers')}</h2><p>${T('Cook steps one at a time. Timers are built in.')}</p></div>`,
      `<div class="wslide wsect"><h2 style="text-align:center">${T('Make Prepd yours')}</h2><p style="text-align:center">${T('No account needed. You can change this later in Settings.')}</p><div class="wlbl">${T('Language')}</div><div class="wlgs" id="wlg">${LANGS.map(l => `<button type="button" data-lang="${l.c}" class="${l.c === lang ? 'on' : ''}" aria-pressed="${l.c === lang}">${esc(l.n)}</button>`).join('')}</div><div class="wlbl">${T('Kitchen mode')}</div><div class="opts" style="gap:.5rem"><button type="button" class="opt${full ? ' on' : ''}" data-mode="full" aria-pressed="${full}"><span class="oe">${ic('basket', 24)}</span><div class="t"><b>${T('Full kitchen')}</b><div class="s">${T('Pantry, recipes and an automatic grocery list.')}</div></div></button><button type="button" class="opt${full ? '' : ' on'}" data-mode="simple" aria-pressed="${!full}"><span class="oe">${ic('edit', 24)}</span><div class="t"><b>${T('Simple planner')}</b><div class="s">${T('A meal plan and a shopping list, nothing else.')}</div></div></button></div><div class="wlbl">${T('Diet preference')}</div><div class="wsub">${T('Used when you add meals and tap Surprise me.')}</div><div class="wprefs" id="wdp">${prompts.map(([k, l]) => `<button type="button" data-diet="${k}" class="${pref === k ? 'on' : ''}" aria-pressed="${pref === k}">${T(l)}</button>`).join('')}</div></div>`
    ];
    const render = () => {
      const all = slides(), last = i === lastSlide;
      el.innerHTML = `<div class="wtop"><button type="button" class="cp" id="winst">${T('Install Prepd')}</button><button type="button" class="cp" id="wskip"${last ? ' hidden' : ''}>${T('Skip')}</button></div><div class="logo"><svg viewBox="0 0 32 32" width="34" height="34"><circle cx="16" cy="18" r="11" fill="var(--acc)"/><path d="M16 8c-1-3-4-4-6-3 2 0 3 1 3 3-2 0-4 1-5 2 3-1 6 0 8-1 2 1 5 0 8 1-1-1-3-2-5-2 0-2 1-3 3-3-2-1-5 0-6 3z" fill="#2fb36b"/></svg>Prepd</div><div class="wclip" id="wc"><div class="wtrack" id="wt" style="transform:translateX(${isRtl(lang) ? i * 100 : -i * 100}%)">${all.join('')}</div></div><div class="dots" id="wd">${all.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="wnav" id="wnav"><button type="button" class="g" id="wb" style="visibility:${i ? 'visible' : 'hidden'}"><span class="chev" aria-hidden="true">‹</span> ${T('Back')}</button><button type="button" id="wn">${last ? T('Start using Prepd') : T('Next')}</button></div>`;
    };
    const go = n => { i = Math.max(0, Math.min(lastSlide, n)); render(); el.scrollTop = 0; };
    const finish = async () => {
      try { localStorage.setItem('prepd_onboarded', '1') } catch { }
      await db.appSettings.put({ key: 'onboarded', value: true });
      await setKitchen(full);
      diet.setDiet({ p: pref === 'none' ? [] : [pref], c: [], s: 0 });
      await saveSet('diet', diet.get());
      el.classList.add('out');
      setTimeout(() => { el.remove(); res(lang !== bootL ? 'lang' : true) }, 300);
    };
    el.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'winst') return installSheet();
      if (b.id === 'wskip') return go(lastSlide);
      if (b.id === 'wn') { if (i < lastSlide) return go(i + 1); return finish() }
      if (b.id === 'wb') return go(i - 1);
      if (b.dataset.lang) {
        const c = b.dataset.lang; if (c === lang) return;
        lang = c; setLang(c);
        try { document.documentElement.lang = c; document.documentElement.dir = isRtl(c) ? 'rtl' : 'ltr' } catch { }
        await loadCat(c); render(); return;
      }
      if (b.dataset.mode) { full = b.dataset.mode !== 'simple'; render(); return }
      if (b.dataset.diet) { pref = b.dataset.diet; render(); return }
    };
    render();
  });
}
async function maybeWelcome() {
  if ((await db.appSettings.get('onboarded'))?.value || localStorage.getItem('prepd_onboarded')) return false;
  const n = (await Promise.all([db.pantryItems, db.recipes, db.mealPlans, db.groceryList].map(t => t.count()))).reduce((a, b) => a + b, 0);
  if (n > 0) { await db.appSettings.put({ key: 'onboarded', value: true }); return false }
  return await welcome();
}
const MAIN = 'main';
let LISTS = [{ id: MAIN, name: 'Groceries' }], ACTIVE = MAIN;
const lid = i => LISTS.some(l => l.id === i.listId) ? i.listId : MAIN;
async function loadLists() {
  const [a, b] = await Promise.all([db.appSettings.get('lists'), db.appSettings.get('device_activeList')]);
  LISTS = a?.value?.length ? a.value : [{ id: MAIN, name: 'Groceries' }];
  if (!LISTS.some(l => l.id === MAIN)) LISTS.unshift({ id: MAIN, name: 'Groceries' });
  ACTIVE = LISTS.some(l => l.id === b?.value) ? b.value : MAIN;
}
function listSheet(l) {
  const sh = sheet(`<h3>${l ? 'List options' : 'New list'}</h3><input id="nm" placeholder="List name, e.g. Party" aria-label="List name" value="${l ? esc(l.name) : ''}" maxlength="30" autocomplete="off"><div class="err" id="er"></div><button id="sv" style="width:100%">${l ? 'Save name' : 'Create list'}</button>${l && l.id !== MAIN ? '<button class="r" id="rm" style="width:100%;margin-top:.4rem">Delete list and its items</button>' : ''}`);
  sh.el.onkeydown = e => { if (e.key === 'Enter') sh.q('#sv').click() };
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'sv') {
      const name = clean(sh.q('#nm').value, 30);
      if (!name) return sh.q('#er').textContent = 'Give the list a name.';
      if (LISTS.some(x => x.id !== l?.id && x.name.toLowerCase() === name.toLowerCase())) return sh.q('#er').textContent = 'You already have a list with that name.';
      if (l) l.name = name;
      else { const id = 'l' + Date.now().toString(36); LISTS.push({ id, name }); ACTIVE = id; await saveSet('device_activeList', id) }
      await saveSet('lists', LISTS); sh.close(); render()
    }
    if (b.id === 'rm' && await confirmDel(b)) {
      const ids = (await db.groceryList.toArray()).filter(i => lid(i) === l.id).map(i => i.id);
      await db.groceryList.bulkDelete(ids);
      LISTS = LISTS.filter(x => x.id !== l.id); ACTIVE = MAIN;
      await saveSet('lists', LISTS); await saveSet('device_activeList', ACTIVE); sh.close(); render(); syncSoon()
    }
  };
}
let doneOpen = false;
async function priceSheet(items) {
  const uniq = [...new Map(items.map(i => [priceKey(i.name), i.name])).entries()].filter(([k]) => k).sort((a, b) => a[1].localeCompare(b[1]));
  const saved = normalizePrices((await db.appSettings.get(PRICE_KEY))?.value);
  const sh = sheet(`<h3>Set prices</h3><div class="note">Add a rough price for each item you buy. Optional. An estimate from your own numbers, not store prices.</div>${uniq.length ? uniq.map(([k, n]) => `<div class="f" style="align-items:center;margin:.35rem 0"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(n)}</span><input data-price="${esc(k)}" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" value="${saved[k] ?? ''}" aria-label="${esc(n)} price" style="max-width:7rem;margin:0"></div>`).join('') : empty('cart', 'Nothing to buy', 'Tap + to add what you need.')}<div class="err" id="er"></div><button id="psv" style="width:100%">Save prices</button>`);
  sh.el.onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.id !== 'psv') return;
    const next = {};
    sh.el.querySelectorAll('[data-price]').forEach(inp => { const v = +inp.value; if (inp.value.trim() !== '' && Number.isFinite(v) && v > 0) next[inp.dataset.price] = Math.min(100000, Math.round(v * 100) / 100); });
    await db.appSettings.put({ key: PRICE_KEY, value: next });
    sh.close(); toast('Prices saved'); render(); syncSoon();
  };
}
async function renderGrocery() {
  const gen = renderGen, [all, priceRow] = await Promise.all([db.groceryList.toArray(), db.appSettings.get(PRICE_KEY)]), now = Date.now();
  if (gen !== renderGen) return;
  const dn0 = all.filter(i => i.checked).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)), dead = new Set(dn0.filter((i, k) => !i.doneAt || now - i.doneAt > 12096e5 || k >= 60).map(i => i.id));
  if (dead.size) db.groceryList.bulkDelete([...dead]);
  const g = all.filter(i => !i.checked && lid(i) === ACTIVE), dn = dn0.filter(i => !dead.has(i.id) && lid(i) === ACTIVE), cur = LISTS.find(l => l.id === ACTIVE);
  head('Grocery', g.length ? `${g.length} to buy` : '');
  const row = i => {
    const t = groceryText(i), food = i.food !== false;
    return `<div class="row" data-row="${esc(i.id)}"><button class="chk" data-buy="${esc(i.id)}" aria-label="Mark ${esc(i.name)} bought"></button>${badge(i.name, food ? 'plate' : 'bag')}<div class="t"><b>${esc(t.title)}</b>${i.basic ? (i.note ? `<div class="s">${esc(i.note)}</div>` : '') : `<div class="s">${esc(t.sub)}</div>`}${i.auto || i.basic || !KITCHEN ? '' : `<button class="tag" data-food="${esc(i.id)}">${food ? 'Goes to pantry' : 'Not food · stays off pantry'}</button>`}</div><button class="r" data-x="${esc(i.id)}" style="padding:.4rem" aria-label="Remove">✕</button></div>`
  };
  const drow = i => `<div class="row" data-row="${esc(i.id)}">${badge(i.name, i.food !== false ? 'plate' : 'bag')}<div class="t"><b>${esc(i.name)}</b></div><button class="g" data-undo="${esc(i.id)}" style="padding:.4rem .8rem;font-size:.85rem">Add back</button></div>`;
  const dsec = dn.length ? `<details class="fold" id="gd" style="margin-top:1rem"${doneOpen ? ' open' : ''}><summary>Checked off <span class="s" style="font-weight:500">${dn.length}</span></summary>${dn.map(drow).join('')}<button class="r" data-clr="1" style="width:100%">Clear checked items</button></details>` : '';
  const bar = `<div class="f" style="margin-bottom:.8rem"><select id="lsel" aria-label="Grocery list" style="flex:1;margin:0">${LISTS.map(l => `<option value="${esc(l.id)}"${l.id === ACTIVE ? ' selected' : ''}>${esc(l.name)} (${all.filter(i => !i.checked && lid(i) === l.id).length})</option>`).join('')}<option value="__new">＋ New list…</option></select><button class="g" id="lopt" style="flex:none" aria-label="List options">⋯</button></div>`;
  const prices = normalizePrices(priceRow?.value), est = estimateWeekly(g, prices);
  const estLine = est.priced ? `<b>This week: about ${formatEstimate(est.total)}</b><div class="s">An estimate from your own numbers, not store prices.</div>${est.missing ? `<div class="s">Estimated from ${est.priced} of ${est.count} items.</div>` : ''}` : `<b>Weekly cost estimate</b><div class="s">Set prices to see a weekly estimate.</div>`;
  const costHtml = `<div class="acct" style="display:block;background:var(--card);margin-bottom:.6rem"><div class="f" style="align-items:center"><div class="t" style="flex:1">${estLine}</div><button class="g" id="prices" style="flex:none">${est.priced || Object.keys(prices).length ? 'Edit prices' : 'Set prices'}</button></div></div>`;
  const secHtml = GROUP_GROCERY
    ? groupBySection(g, item => grocerySection(item)).map(gr => `<h4 class="gsec" style="margin:.9rem 0 .3rem">${esc(SECTION_LABELS[gr.section])}</h4>${gr.items.map(row).join('')}`).join('')
    : g.map(row).join('');
  m.innerHTML = bar + (g.length ? costHtml + secHtml : empty('cart', 'Nothing to buy', KITCHEN && ACTIVE === MAIN ? 'Meals you plan add missing ingredients here.' : 'Tap + to add what you need.')) + dsec + '<button class="fab" data-new aria-label="Add item">+</button>';
  const gd = $('#gd'); if (gd) gd.ontoggle = e => { doneOpen = e.target.open };
  $('#lsel').onchange = async e => {
    const v = e.target.value;
    if (v === '__new') { e.target.value = ACTIVE; return listSheet() }
    ACTIVE = v; await saveSet('device_activeList', v); render()
  };
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'lopt') return listSheet(cur);
    if (b.id === 'prices') return priceSheet(g);
    if (d.undo) { await db.groceryList.update(+d.undo, { checked: 0, doneAt: null }); render(); return }
    if (d.clr) { await db.groceryList.bulkDelete(dn.map(i => i.id)); render(); return }
    if (d.food) {
      const it = await db.groceryList.get(+d.food), now = !(it.food !== false);
      await db.groceryList.update(it.id, { food: now }); await setOverride(it.name, now); render(); return
    }
    if (d.buy || d.x) {
      const rowEl = $(`[data-row="${d.buy || d.x}"]`);
      if (d.buy) {
        if (b.dataset.busy) return;
        b.dataset.busy = '1'; b.disabled = true;
        try {
          const it0 = await db.groceryList.get(+d.buy); b.classList.add('on'); b.textContent = '✓'; burst(b); await new Promise(r => setTimeout(r, 220));
          const r = await restockFromGrocery(+d.buy, { skipPantry: !KITCHEN }); habits.record('grocery').catch(() => { });
          if (it0) { const { id, ...rest } = it0; await db.groceryList.add({ ...rest, checked: 1, doneAt: Date.now() }); if (!it0.auto) ghAdd(it0.name, it0.qty, it0.unit, it0.note) }
          toast(r && r.pantry === false ? 'Checked off' : 'Moved to pantry');
          if (rowEl) rowEl.classList.add('gone'); setTimeout(render, 200);
        } catch (err) { delete b.dataset.busy; b.disabled = false; b.classList.remove('on'); toast(err.message || 'Couldn’t check that off. Try again.'); render() }
        return;
      }
      await db.groceryList.delete(+d.x);
      if (rowEl) rowEl.classList.add('gone'); setTimeout(render, 200)
    }
    if ('new' in d) {
      if (!KITCHEN) return basicGrocerySheet();
      const known = await loadKnown();
      const sh = sheet(`<h3>Add to list</h3><input id="nm" placeholder="Name, e.g. milk or napkins" aria-label="Name" autocomplete="off" maxlength="80"><div class="sg chips" id="sg"></div><div class="uh" id="fh"></div><div class="f"><input id="q" type="number" inputmode="decimal" placeholder="Amount" aria-label="Amount">${unitSel('u', 'g')}</div><div class="err" id="er"></div><button id="sv" style="width:100%">Add to list</button>`);
      const ga = gAuto(sh);
      let t; sh.el.oninput = ev => {
        if (ev.target.id !== 'nm') return; ga.draw(); clearTimeout(t);
        t = setTimeout(() => {
          const v = clean(ev.target.value), fh = sh.q('#fh'); if (!fh) return;
          if (!v) { fh.textContent = ''; return }
          const c = classifyFast(v, known); fh.className = 'uh ' + (c.food ? 'ok' : '');
          fh.textContent = c.food ? 'Food · goes to your pantry when bought' : 'Looks like a non-food item · stays off your pantry'
        }, 150)
      };
      sh.el.onclick = async ev => {
        const gp = ev.target.closest('[data-gp]');
        if (gp) { if (ga.tap(gp.dataset.gp)) return; const x = GH.find(y => lk(y.name) === lk(gp.dataset.gp)); if (x) { sh.q('#nm').value = x.name; if (x.qty > 0) sh.q('#q').value = q1(x.qty); if (UNITS.includes(x.unit)) sh.q('#u').value = x.unit; sh.q('#nm').dispatchEvent(new Event('input', { bubbles: true })) } return }
        if (ev.target.id !== 'sv') return;
        const name = clean(sh.q('#nm').value), qty = +sh.q('#q').value, unit = sh.q('#u').value;
        if (!name || !(qty > 0) || !UNITS.includes(unit)) return sh.q('#er').textContent = 'Enter a name and an amount greater than 0.';
        const btn = ev.target.closest('#sv'); if (btn.dataset.busy) return; btn.dataset.busy = '1'; btn.disabled = true;
        const c = classifyFast(name, known), un = !c.food && (unit === 'g' || unit === 'ml') ? 'pcs' : unit;
        try {
          await db.groceryList.add({ name, qty, unit: un, checked: 0, food: c.food, why: c.why, listId: ACTIVE });
          ghAdd(name, qty, un);
          sh.close(); render();
        } catch (x) { delete btn.dataset.busy; btn.disabled = false; sh.q('#er').textContent = x.message || 'Couldn’t add that item.' }
      }
    }
  };
}
async function healPantry() {
  const fix = (await db.pantryItems.toArray()).filter(i => (i.unit === 'kg' || i.unit === 'l') && i.qty > 0 && i.capacity >= 200 && i.capacity / i.qty >= 50);
  if (fix.length) await db.pantryItems.bulkPut(fix.map(i => ({ ...i, capacity: Math.max(i.qty, i.capacity / 1000) })));
  return fix.length > 0;
}
const offline = () => $('#ob').classList.toggle('on', !navigator.onLine);
addEventListener('online', () => { offline(); autoSync() }); addEventListener('offline', offline);
let gBadge = 0;
const drawNav = () => { $('#n').innerHTML = [['plan', 'Plan'], ['pantry', 'Pantry'], ['grocery', 'Grocery'], ['settings', 'Settings']].filter(([k]) => KITCHEN || k !== 'pantry').map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>${l}${k === 'grocery' && gBadge ? `<span class="bd">${gBadge}</span>` : ''}</button>`).join('') };
async function goHash(h) {
  const k = String(h || '').replace(/^.*#/, '');
  if (k === 'checkin' && KITCHEN) { tab = 'pantry'; render().then(() => checkinSheet()) }
  else if (k === 'cooknow') { tab = 'plan'; render().then(() => { if (KITCHEN) cookNowSheet() }) }
  else if (['plan', 'pantry', 'grocery', 'settings'].includes(k)) { tab = k; render() }
}
async function render() {
  const myGen = ++renderGen, t0 = performance.now();
  if (SHARED) { const nav = $('#n'); if (nav) nav.style.display = 'none'; return renderShared(); }
  const nav = $('#n'); if (nav) nav.style.display = '';
  if (!KITCHEN && tab === 'pantry') tab = 'plan';
  const activeTab = tab;
  drawNav();
  const [n] = await Promise.all([db.groceryList.where('checked').equals(0).count(), ({ plan: renderPlan, pantry: renderPantry, grocery: renderGrocery, settings: renderSettings }[activeTab])()]);
  if (myGen !== renderGen) return;
  if (n !== gBadge) { gBadge = n; drawNav() }
  push.sync().catch(() => { });
  firstUse(topic(), 450, true);
  if (PERF) console.log(`[perf] ${tab} drawn in ${Math.round(performance.now() - t0)} ms`);
}
async function safeRender() {
  const stuck = await Promise.race([render().then(() => false), sleep(4000).then(() => true)]);
  if (stuck) { try { db.close(); await db.open() } catch { } await render() }
}
$('#n').onclick = e => { const t = e.target.closest('button')?.dataset.t; if (t && t !== tab) { tab = t; scrollTo(0, 0); m.classList.add('stagger'); setTimeout(() => m.classList.remove('stagger'), 600); render().then(() => pop(m)) } };
function sharedPlanData() {
  const p = referral.pendingPlan && referral.pendingPlan();
  if (!p || !Array.isArray(p.days)) return { days: [], weekStart: '' };
  const days = [];
  for (const d of p.days.slice(0, 7)) {
    if (!d || typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue;
    const meals = [];
    for (const m of (Array.isArray(d.meals) ? d.meals : []).slice(0, 12)) {
      if (!m || typeof m.name !== 'string') continue;
      const name = clean(m.name, 80); if (!name) continue;
      meals.push({ name, slot: ['breakfast', 'lunch', 'dinner'].includes(m.slot) ? m.slot : 'dinner' });
    }
    days.push({ date: d.date, meals });
  }
  return { days, weekStart: typeof p.weekStart === 'string' ? p.weekStart : '', style: p.style === 'menu' ? 'menu' : 'classic' };
}
function renderShared() {
  renderGen++;
  head('a week plan shared with you', 'Shared with you');
  const p = sharedPlanData(), menu = p.style === 'menu';
  const slotLabel = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
  const keep = menu
    ? `<div class="acct" style="display:block;background:var(--card)"><div style="font-size:.7rem;color:var(--mute);text-transform:uppercase;letter-spacing:.06em">Week plan</div><b style="font-size:1.05rem;letter-spacing:-.02em">make an account to keep this plan and plan your own week</b><div style="margin-top:.35rem;border-top:1px dashed var(--line);padding-top:.35rem;font-size:.84rem;color:var(--mute)">Use this week adds these meals to your planner.</div></div>`
    : `<div class="acct" style="display:block;background:var(--accT)"><b style="font-size:1.05rem;letter-spacing:-.02em;color:var(--acc)">make an account to keep this plan and plan your own week</b><div class="s" style="margin-top:.25rem">Use this week adds these meals to your planner.</div></div>`;
  m.innerHTML = `<div class="note">A week of meals from someone using Prepd. Add it to your planner, then change it to suit you.</div>` + keep +
    `<div${menu ? ' style="margin-top:.9rem"' : ''}></div>` +
    (p.days.length ? p.days.map(d => `<div class="wd"${menu ? ' style="border-inline-start:4px solid var(--acc)"' : ''}><div class="wh"><b>${esc(fmt(d.date, { weekday: 'long' }))}</b><span>${esc(fmt(d.date, { day: 'numeric', month: 'short' }))}</span></div>${d.meals.length ? d.meals.map(x => `<div class="wm" style="--c:var(--acc)"><i></i>${menu ? `<span style="min-width:4.6rem;color:var(--mute);font-size:.76rem;font-weight:600">${slotLabel[x.slot] || 'Meal'}</span>` : ''}<span class="nm">${esc(x.name)}</span></div>`).join('') : '<div class="s" style="color:var(--mute);padding:0 .2rem .35rem">No meals planned</div>'}</div>`).join('') : empty('calendar', 'No meals in this plan', 'This shared week has no meals yet.')) +
    `<div style="height:.9rem"></div><button id="useplan" style="width:100%">Use this week</button>${cloud.signedIn() ? '' : '<button class="g" id="shsignin" style="width:100%;margin-top:.5rem">I already have an account</button>'}`;
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'shsignin') { authSheet('signin', { done: async () => { if (referral.isOn()) { try { await referral.refreshStatus() } catch { } } SHARED = true; renderShared(); } }); return; }
    if (b.id !== 'useplan') return;
    busy(b, 1, 'Adding…');
    try {
      const data = sharedPlanData(), recs = await db.recipes.toArray(), byName = new Map(recs.map(r => [lk(r.name), r.id])), old = await db.mealPlans.toArray(), has = new Set(old.map(x => `${x.date}|${x.slot}|${x.recipeId}`));
      const strict = diet.strict(); let added = 0, first = ''; const skipped = [], flagged = [];
      for (const d of data.days) for (const meal of d.meals) {
        const bad = diet.scan([meal.name]);
        if (bad.length) { flagged.push(meal.name); if (strict) { skipped.push(meal.name); continue; } }
        const key = lk(meal.name); let rid = byName.get(key);
        if (!rid) { rid = await db.recipes.add({ name: meal.name, ingredients: [], servings: 1, basic: true, steps: [] }); byName.set(key, rid) }
        const mk = `${d.date}|${meal.slot}|${rid}`; if (has.has(mk)) continue;
        await db.mealPlans.add({ date: d.date, slot: meal.slot, recipeId: rid, portions: 1, logged: 0 }); has.add(mk); added++; if (!first || d.date < first) first = d.date;
      }
      const uniq = a => [...new Set(a)];
      const skippedNames = uniq(skipped), flaggedNames = uniq(flagged);
      const dietNote = skippedNames.length
        ? ` Skipped ${skippedNames.length} meal${skippedNames.length === 1 ? '' : 's'} that don’t fit your diet: ${skippedNames.slice(0, 4).join(', ')}${skippedNames.length > 4 ? '…' : ''}.`
        : flaggedNames.length ? ` Heads up: ${flaggedNames.slice(0, 4).join(', ')}${flaggedNames.length > 4 ? '…' : ''} doesn’t fit your diet.` : '';
      if (!added && skippedNames.length) { toast(`No meals added.${dietNote}`); busy(b, 0, 'Use this week'); return; }
      SHARED = false; sel = first || today(); tab = 'plan'; $('#n').style.display = ''; m.classList.add('stagger'); setTimeout(() => m.classList.remove('stagger'), 600); await render();
      if (cloud.signedIn()) { await syncNow(); toast((added ? 'This week added to your plan' : 'Those meals are already in your plan') + dietNote); }
      else { toast('This week saved. Create an account to keep it.' + dietNote); authSheet('signup', { done: async () => { if (referral.isOn()) { try { await referral.refreshStatus() } catch { } } render() } }); }
    } catch (err) { toast(err.message || 'Couldn’t add this week.'); busy(b, 0, 'Use this week'); }
  };
}
const hb = document.createElement('div'); hb.id = 'hb';
hb.innerHTML = `<button id="rf" aria-label="Refresh and sync">${ic('refresh-cw', 17)}</button><button id="hp" aria-label="Help">?</button>`;
$('header').append(hb);
$('#hp').onclick = () => helpSheet(topic());
$('#rf').onclick = async e => {
  const b = e.currentTarget; if (b.classList.contains('spin')) return;
  b.classList.add('spin'); const t0 = Date.now();
  const r = await syncNow(); await render();
  const w = 700 - (Date.now() - t0); if (w > 0) await sleep(w);
  b.classList.remove('spin');
  toast(syncToast(r));
};
offline();
let trc = null;
const trProg = p => { if (!trc) { trc = document.createElement('div'); trc.className = 'toast on'; trc.dataset.nt = '1'; document.body.append(trc) } trc.textContent = `Downloading translator… ${Math.round(p * 100)}%` };
const trDone = () => { if (trc) { trc.remove(); trc = null } };
(async () => {
  try {
    requestPersistence().catch(() => { });
    if (await autoRestore()) cloud.resetSync();
    await loadPrefs();
    const langReady = initLang().catch(() => { });
    await Promise.race([langReady, new Promise(r => setTimeout(r, 120))]);
    // The app shell is running: the boot overlay must not appear while the user is onboarding or using the app.
    window.__bootReady?.();
    // Referral checks run in the background; only an invite link in this URL needs to resolve before first paint.
    const inviteLink = /^[A-Z0-9]{8}$/.test(String(new URLSearchParams(location.search).get('invite') || '').trim().toUpperCase());
    const refReady = referral.init().then(on => on ? referral.loadInvite() : null).catch(() => null);
    let sharedPlan = null;
    if (inviteLink) { sharedPlan = await refReady; if (sharedPlan) SHARED = true; }
    else refReady.then(sp => { if (sp && !SHARED) { SHARED = true; renderShared(); } });
    const fresh = sharedPlan ? false : await maybeWelcome();
    if (fresh === 'lang') { location.reload(); return }
    if (fresh) markNotice();
    m.classList.add('stagger'); setTimeout(() => m.classList.remove('stagger'), 600);
    setOnChange(async () => {
      if (!cloud.isReady()) return;
      const r = await cloud.sync();
      if (r === 'pulled') { await loadPrefs(); if (!sheetStack.length) render() }
      if (r === 'err') toast(`Couldn’t sync: ${cloud.getError() || 'check your connection'}`);
      else if (r === 'pulled' || r === 'dirty' || r === 'same') { const n = syncNotes(); if (n) toast(n) }
    });
    await safeRender();
    window.__ok = 1; const bt = document.getElementById('boot'); if (bt) bt.style.display = 'none';
    if (curLang() !== 'en') startTranslate(trProg).then(r => { trDone(); if (r === 'fail') toast('Couldn’t connect to translation. Some text stays in English.') }).catch(trDone);
    timers.resume(); drawTimers();
    if (location.hash) goHash(location.hash);
    addEventListener('hashchange', () => { if (location.hash) goHash(location.hash) });
    if (KITCHEN) loadEngine().then(() => { Promise.all([healPantry(), backfill()]).then(r => r.some(Boolean) && render()); return syncSoon() }).catch(() => { });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !sheetStack.length) { cloud.touchOpen(); if (!db.isOpen()) db.open().catch(() => { }); safeRender(); autoSync() } });
    cloud.init().then(async ok => {
      if (!ok || !cloud.signedIn()) return; cloud.touchOpen();
      push.sync(true).catch(() => { });
      const r = await cloud.sync(); if (r !== 'err') lastPull = Date.now();
      if (r === 'pulled') { await loadPrefs(); render() }
      await refReady;
      if (referral.isOn()) { try { await referral.refreshStatus() } catch { } }
      await maybeInviteNudge(fresh, sharedPlan);
      await maybeFeedback(fresh, sharedPlan);
      const jc = String(new URLSearchParams(location.search).get('joincode') || '').trim().toUpperCase();
      if (/^[A-HJ-NP-Z2-9]{8}$/.test(jc) && !sheetStack.length) familySheet(jc);
      if (tab === 'settings' && !fresh) render()
    }).catch(() => { });
    if (!fresh && !sharedPlan) setTimeout(updateNotice, 900);
    setInterval(autoSync, 30000);
    if ('serviceWorker' in navigator) {
      const hadController = !!navigator.serviceWorker.controller; let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload() } });
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(async r => { try { await r.periodicSync?.register('shortage-check', { minInterval: 36e5 }) } catch { } }).catch(() => { });
      navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'check-shortages') return checkUpcomingMenuShortages(48).catch(() => { }); if (e.data && typeof e.data.go === 'string') { try { const u = new URL(e.data.go, location.href); if (u.origin === location.origin) goHash(u.hash || '') } catch { } } })
    }
    setInterval(() => checkUpcomingMenuShortages(48).catch(() => { }), 36e5);
  } catch (e) {
    console.error(e);
    const blocked = /indexeddb|storage|quota|dexie|database|openerror|invalidstate/i.test(String(e?.name) + ' ' + String(e?.message));
    errorScreen(blocked ? 'Storage is blocked' : 'Prepd couldn’t start', blocked ? 'Prepd needs to save data on your device, but your browser is blocking storage. Turn off private browsing or allow site data, then reload.' : 'Something went wrong while opening the app. Your data is safe. Try reloading.');
  }
})();
