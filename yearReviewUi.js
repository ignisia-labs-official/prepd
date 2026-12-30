// yearReviewUi.js
// "Your {year} in Prepd": a full-screen, step-by-step review built only from the user's stored
// rows. Loaded from boot.js so the rest of the app code stays untouched. All styles use the
// app's existing theme variables, so the six colour themes keep working. The review carries
// data-nt so the app translator leaves it alone; its copy comes from yearReviewText.js.
import { db } from './db.js';
import { curLang } from './i18n.js';
import { ic } from './icons.js';
import { REVIEW_YEAR, computeYearReview } from './yearReview.js';
import { shareYearCard } from './shareCard.js';
import { reviewT } from './yearReviewText.js';
import * as cloud from './cloud.js';
import { referralLink, reviewShareLine } from './shareLinks.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(t) {
  const e = document.createElement('div'); e.className = 'toast';
  e.setAttribute('role', 'status'); e.setAttribute('aria-live', 'polite'); e.setAttribute('aria-atomic', 'true');
  e.textContent = t; document.body.append(e);
  requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('on')));
  setTimeout(() => { e.classList.remove('on'); setTimeout(() => e.remove(), 400) }, 2600);
}

const CSS = `.yir-entry{display:flex;align-items:center;gap:.9rem;width:100%;text-align:start;background:linear-gradient(135deg,var(--accT),var(--card) 72%);color:var(--ink);border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.5rem;padding:1rem 1.1rem;margin-bottom:1rem}
.yir-entry:active{transform:scale(.98)}
.yir-entry .t{flex:1;min-width:0}.yir-entry b{font-size:1.05rem;letter-spacing:-.01em;color:var(--ink)}.yir-entry .s{color:var(--mute);font-size:.86rem;line-height:1.35;margin-top:.1rem}
.yir{position:fixed;inset:0;z-index:55;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;justify-content:center;padding:calc(env(safe-area-inset-top) + .9rem) 1rem calc(env(safe-area-inset-bottom) + 1.2rem);opacity:0;transition:opacity .2s}
.yir.on{opacity:1}
.yir-in{width:100%;max-width:34rem;display:flex;flex-direction:column;min-height:100%}
.yir-top{display:flex;align-items:center;justify-content:space-between;gap:.6rem}
.yir-brand{display:flex;align-items:center;gap:.4rem;font-weight:850;font-size:1.05rem;letter-spacing:-.02em;color:var(--acc)}
.yir-x{width:2.6rem;height:2.6rem;padding:0;border-radius:50%;background:var(--accT);color:var(--acc);box-shadow:none;font-size:1rem;display:grid;place-items:center}
.yir h2{font-size:2.1rem;line-height:1.05;letter-spacing:-.03em;margin:.9rem 0 .15rem;font-weight:800;color:var(--ink)}
.yir-tag{color:var(--mute);font-size:.95rem}
.yir-body{flex:1;display:flex;flex-direction:column;justify-content:center;padding:1.2rem 0 .4rem;min-height:0}
.yir-stage{flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:1rem 0}
.yir-step{animation:rise .32s var(--ease) both;display:flex;flex-direction:column;align-items:center;text-align:center}
.yir-num{font-size:5.6rem;line-height:1;font-weight:850;letter-spacing:-.04em;color:var(--acc);font-variant-numeric:tabular-nums}
.yir-lab{font-size:1.35rem;font-weight:750;letter-spacing:-.02em;color:var(--ink);margin-top:.7rem}
.yir-sub{color:var(--mute);margin-top:.3rem;font-size:.95rem;max-width:22rem}
.yir-kicker{font-size:.82rem;font-weight:750;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.yir-month{font-size:4.2rem;line-height:1.05;font-weight:850;letter-spacing:-.04em;color:var(--acc);margin:.5rem 0 .2rem}
.yir-body .dots{margin:1.1rem 0 .9rem}
.yir-nav{gap:.6rem}
.yir-nav>*{flex:1;padding:.95rem;font-size:1.02rem}
.yir-sum{align-items:stretch;text-align:start}
.yir-grid{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin:.9rem 0 1rem}
.yir-gitem{background:var(--card);border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.3rem;padding:.8rem .85rem;display:flex;flex-direction:column;gap:.1rem;min-width:0}
.yir-gitem b{font-size:1.7rem;line-height:1.05;font-weight:850;color:var(--acc);letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.yir-gitem span{color:var(--mute);font-size:.82rem;line-height:1.25}
.yir-gitem.yir-wide{grid-column:1/-1;flex-direction:row;align-items:baseline;gap:.5rem;flex-wrap:wrap}
.yir-gitem.yir-wide b{font-size:1.35rem}
.yir-sum>button{width:100%}
.yir-done{margin-top:.55rem}
.yir-empty .ei{width:4.6rem;height:4.6rem;border-radius:50%;background:var(--accT);color:var(--acc);display:grid;place-items:center;margin-bottom:.9rem}
.yir-empty .ei svg{width:2.1rem;height:2.1rem}
.yir-empty b{font-size:1.3rem;letter-spacing:-.02em;color:var(--ink)}
.yir-empty p{color:var(--mute);margin:.4rem 0 1.2rem;max-width:21rem}
.yir-empty button{min-width:12rem}
.yir-ref{display:flex;align-items:center;gap:.5rem;width:100%;margin:0 0 .7rem;padding:.55rem .7rem;border:2px solid var(--line);border-radius:1rem;background:var(--card);text-align:start}
.yir-ref-t{flex:1;min-width:0;color:var(--mute);font-size:.8rem;line-height:1.3;word-break:break-word}
.yir-copy{flex:none;padding:.45rem .8rem;font-size:.84rem;border-radius:.8rem;box-shadow:none}`;

const yirEntry = tr => `<button class="yir-entry" type="button" data-yir="1" data-nt=""><span class="fem">${ic('sparkles', 26)}</span><div class="t"><b>${esc(tr('Your {year} in Prepd', { year: REVIEW_YEAR }))}</b><div class="s">${esc(tr('See your year in the kitchen and share it'))}</div></div><span style="color:var(--mute)" aria-hidden="true">›</span></button>`;

async function copyLink(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(ta); ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false }
}

let YIR = null;
async function openYearReview() {
  if (YIR) return;
  const tr = reviewT(curLang());
  const uname = cloud.signedIn() ? cloud.username() : '', ref = referralLink(uname);
  const rows = await Promise.all([db.mealPlans.toArray(), db.pantryItems.toArray(), db.groceryList.toArray(), db.appSettings.get('saver')]).catch(() => null);
  if (!rows) return toast(tr('Couldn’t open your review. Try again.'));
  const [mealPlans, pantryItems, groceryList, saverRow] = rows, data = computeYearReview({ mealPlans, pantryItems, groceryList, saver: saverRow?.value });
  const monthName = mo => new Date(Date.UTC(data.year, mo - 1, 15)).toLocaleDateString(curLang(), { month: 'long', timeZone: 'UTC' });
  const el = document.createElement('div');
  el.className = 'yir'; el.setAttribute('data-nt', ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'yirTitle');
  el.innerHTML = `<div class="yir-in"><div class="yir-top"><div class="yir-brand"><svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false"><circle cx="16" cy="18" r="11" fill="currentColor"/><path d="M16 8c-1-3-4-4-6-3 2 0 3 1 3 3-2 0-4 1-5 2 3-1 6 0 8-1 2 1 5 0 8 1-1-1-3-2-5-2 0-2 1-3 3-3-2-1-5 0-6 3z" fill="#2fb36b"/></svg>Prepd</div><button class="yir-x" type="button" aria-label="${esc(tr('Close'))}">✕</button></div><h2 id="yirTitle">${esc(tr('Your {year} in Prepd', { year: data.year }))}</h2><div class="yir-tag">${esc(tr('Your year in the kitchen'))}</div><div class="yir-body"></div></div>`;
  document.body.append(el);
  const prevFocus = document.activeElement, prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  function closeYir() {
    if (!YIR) return;
    YIR = null; document.removeEventListener('keydown', onKey, true);
    document.body.style.overflow = prevOverflow;
    el.classList.remove('on'); setTimeout(() => el.remove(), 200);
    try { if (prevFocus && prevFocus.isConnected) prevFocus.focus({ preventScroll: true }) } catch { }
  }
  const onKey = e => {
    if (!YIR) return;
    if (e.key === 'Escape') { e.preventDefault(); closeYir() }
    else if (e.key === 'ArrowRight' && YIR.next) { e.preventDefault(); YIR.next() }
    else if (e.key === 'ArrowLeft' && YIR.prev) { e.preventDefault(); YIR.prev() }
  };
  YIR = { close: closeYir, next: null, prev: null };
  document.addEventListener('keydown', onKey, true);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  el.querySelector('.yir-x').onclick = closeYir;
  const body = el.querySelector('.yir-body'), stats = data.stats;
  if (!data.hasData) {
    body.innerHTML = `<div class="yir-stage"><div class="yir-step yir-empty"><span class="ei">${ic('sparkles', 32)}</span><b>${esc(tr('Nothing to show for {year} yet', { year: data.year }))}</b><p>${esc(tr('Start cooking and your {next} review will have numbers in it.', { next: data.year + 1 }))}</p><button type="button" id="yirDone">${esc(tr('Back to Prepd'))}</button></div></div>`;
    body.querySelector('#yirDone').onclick = closeYir;
    try { body.querySelector('#yirDone').focus({ preventScroll: true }) } catch { }
    return;
  }
  const steps = stats.map(s => ({ type: 'stat', s }));
  if (data.topMonth) steps.push({ type: 'month', m: data.topMonth });
  steps.push({ type: 'summary' });
  let idx = 0;
  const summary = () => `<div class="yir-step yir-sum"><div class="yir-kicker">${esc(tr('Your {year} at a glance', { year: data.year }))}</div><div class="yir-grid">${stats.map(s => `<div class="yir-gitem"><b>${s.value}</b><span>${esc(tr(s.label))}</span></div>`).join('')}${data.topMonth ? `<div class="yir-gitem yir-wide"><b>${esc(monthName(data.topMonth.month))}</b><span>${esc(tr('Cooked the most in'))}</span></div>` : ''}</div><div class="yir-ref"><span class="yir-ref-t" data-nt>${esc(reviewShareLine(tr, uname))}</span>${ref ? `<button type="button" class="g yir-copy" id="yirCopy">${esc(tr('Copy'))}</button>` : ''}</div><button type="button" id="yirShare">${esc(tr('Share'))}</button><button type="button" class="g yir-done" id="yirDone">${esc(tr('Back to Prepd'))}</button></div>`;
  const draw = () => {
    const step = steps[idx], last = idx === steps.length - 1;
    let html;
    if (step.type === 'stat') html = `<div class="yir-step"><div class="yir-num">${step.s.value}</div><div class="yir-lab">${esc(tr(step.s.label))}</div><div class="yir-sub">${esc(tr(step.s.sub))}</div></div>`;
    else if (step.type === 'month') { const m = step.m; html = `<div class="yir-step"><div class="yir-kicker">${esc(tr('Cooked the most in'))}</div><div class="yir-month">${esc(monthName(m.month))}</div><div class="yir-sub">${esc(tr('{n} meals marked eaten', { n: m.meals }))}</div></div>`; }
    else html = summary();
    const dots = steps.length > 1 ? `<div class="dots" aria-hidden="true">${steps.map((_, i) => `<i${i === idx ? ' class="on"' : ''}></i>`).join('')}</div>` : '';
    const nav = last ? '' : `<div class="wnav yir-nav">${idx > 0 ? `<button type="button" class="g" id="yirPrev">${esc(tr('Back'))}</button>` : ''}<button type="button" id="yirNext">${esc(tr('Next'))}</button></div>`;
    body.innerHTML = `<div class="yir-stage">${html}</div>${dots}${nav}`;
    const prev = body.querySelector('#yirPrev'), next = body.querySelector('#yirNext'), done = body.querySelector('#yirDone'), share = body.querySelector('#yirShare'), copy = body.querySelector('#yirCopy');
    YIR.next = next ? () => { idx = Math.min(steps.length - 1, idx + 1); draw() } : null;
    YIR.prev = prev ? () => { idx = Math.max(0, idx - 1); draw() } : null;
    if (prev) prev.onclick = YIR.prev;
    if (next) next.onclick = YIR.next;
    if (done) done.onclick = closeYir;
    if (copy) copy.onclick = async () => { const ok = await copyLink(ref); toast(ok ? tr('Link copied') : tr('Couldn’t copy the link. Try again.')) };
    if (share) share.onclick = async () => {
      if (share.disabled) return; share.disabled = true;
      try { const r = await shareYearCard(data, tr, uname); if (r === 'downloaded') toast(tr('Card saved')) }
      catch { toast(tr('Couldn’t make the card. Try again.')) }
      finally { share.disabled = false }
    };
    try { (share || copy || next || done)?.focus({ preventScroll: true }) } catch { }
  };
  draw();
}

function init() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-yir]')) { e.preventDefault(); openYearReview() } });
  const m = document.getElementById('m'); if (!m) return;
  // Add the entry card to the Plan screen only; other screens are not touched.
  const inject = () => {
    const active = document.querySelector('#n button.on');
    if (!active || active.dataset.t !== 'plan' || m.querySelector('[data-yir]')) return;
    const t = document.createElement('template'); t.innerHTML = yirEntry(reviewT(curLang())); const btn = t.content.firstElementChild;
    const hello = m.querySelector(':scope > .hello'); if (hello) hello.after(btn); else m.prepend(btn);
  };
  const retext = () => { const b = m.querySelector('[data-yir]'); if (b) { const t = document.createElement('template'); t.innerHTML = yirEntry(reviewT(curLang())); b.replaceWith(t.content.firstElementChild) } };
  new MutationObserver(inject).observe(m, { childList: true });
  inject();
  // Keep the entry card in the right language if the user switches language in Settings.
  try { new MutationObserver(retext).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }) } catch { }
}
if (document.body) init(); else document.addEventListener('DOMContentLoaded', init, { once: true });
