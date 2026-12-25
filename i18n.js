import * as T from './translate.js';
// The six most commonly spoken languages (total speakers, Ethnologue 2026):
// English, Mandarin Chinese, Hindi, Spanish, Arabic, French.
const L0 = [
  ['en', 'English', 'English', 'en-US', 'english', 'ltr'],
  ['zh', '中文（简体）', 'Chinese (Simplified)', 'zh-CN', 'chinese mandarin 中文 简体', 'ltr'],
  ['hi', 'हिन्दी', 'Hindi', 'hi-IN', 'hindi हिंदी', 'ltr'],
  ['es', 'Español', 'Spanish', 'es-ES', 'spanish español', 'ltr'],
  ['ar', 'العربية', 'Arabic', 'ar', 'arabic العربية', 'rtl'],
  ['fr', 'Français', 'French', 'fr-FR', 'french français', 'ltr']
];
export const LANGS = L0.map(([c, n, e, b, w, d]) => ({ c, n, e, b, w, dir: d }));
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { } return null };
export const byCode = c => LANGS.find(x => x.c === c);
export const dirOf = c => byCode(c)?.dir || 'ltr';
export const isRtl = c => dirOf(c) === 'rtl';
const sysL = () => {
  try {
    for (const l of navigator.languages || [navigator.language]) {
      const p = String(l || '').toLowerCase().split('-')[0];
      if (byCode(p)) return p;
    }
  } catch { }
  return 'en';
};
let L = (() => { const s = ls('prepd_lang'); return byCode(s) ? s : sysL() })();
const applyDocLang = c => { try { document.documentElement.lang = c; document.documentElement.dir = dirOf(c) } catch { } };
applyDocLang(L);
let cat = null, map = new Map(), pats = [], dyn = new Map(), out = new Set(), need = new Set(), bad = new Set(), tries = new Map(), tmr = 0, svT = 0, obs = 0, rdy = false, loading = null, backoffUntil = 0, gen = 0;
// Recovery codes (XXXXX-XXXXX), invite links and standalone 8-character invite codes.
const RECOVERY_RE = /(?:^|[^A-Za-z0-9])[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}(?=$|[^A-Za-z0-9])/i;
const INVITE_URL_RE = /[?&]invite=[A-Z0-9]{8}(?=$|[^A-Za-z0-9])/i;
const INVITE_TOKEN_RE = /^[A-HJ-NP-Z2-9]{8}$/;
export const isCodeLike = value => {
  const s = String(value ?? '').trim();
  if (!s) return false;
  if (RECOVERY_RE.test(s) || INVITE_URL_RE.test(s)) return true;
  return INVITE_TOKEN_RE.test(s) && /[A-Z]/.test(s) && /\d/.test(s);
};
const cleanDyn = raw => {
  const clean = new Map();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k !== 'string' || typeof v !== 'string' || !k || !v) continue;
    if (isCodeLike(k) || isCodeLike(v)) continue;
    clean.set(k, v);
  }
  return clean;
};
export const curLang = () => L;
export const langName = c => byCode(c)?.n || 'English';
export const isAuto = () => !byCode(ls('prepd_lang'));
export const setLang = c => { if (byCode(c)) { L = c; ls('prepd_lang', c) } };
export const clearLang = () => ls('prepd_lang', null);
const NUM = /\d+(?:[.,]\d+)?/g;
const tpl = k => { const n = []; const t = k.replace(NUM, m => { n.push(m); return '{' + (n.length - 1) + '}' }); return { t, n } };
const fill = (t, n) => { for (let i = 0; i < n.length; i++) if (!t.includes('{' + i + '}')) return null; return t.replace(/\{(\d+)\}/g, (_, i) => n[i] ?? '') };
const mark = v => { if (out.size > 20000) out.clear(); out.add(v.trim()) };
const fin = (s, k, v) => { mark(v); return s.replace(k, () => v) };
const tr = s => {
  const k = s.trim(); if (!k || out.has(k) || isCodeLike(k)) return null;
  let v = map.get(k); if (v !== undefined) return fin(s, k, v);
  for (const [r, t, nm] of pats) { const m = r.exec(k); if (m) return fin(s, k, t.replace(/\{(\w+)\}/g, (_, n) => { const i = nm.indexOf(n); return i >= 0 ? m[i + 1] : '' })) }
  if (L === 'en' || k.length > 2500 || !/\p{L}{2}/u.test(k) || /\d:\d\d/.test(k)) return null;
  const { t, n } = tpl(k);
  if (bad.has(t)) return null;
  v = dyn.get(t);
  if (v !== undefined) { const r = n.length ? fill(v, n) : v; return r ? fin(s, k, r) : null }
  need.add(t); sched(); return null;
};
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT']);
const ATTR = ['placeholder', 'aria-label', 'title', 'alt'];
function txt(n) {
  if (!n.nodeValue || SKIP.has(n.parentNode?.nodeName) || n.parentNode?.closest?.('[data-nt]')) return;
  const v = tr(n.nodeValue); if (v && v !== n.nodeValue) n.nodeValue = v;
}
function att(e) { if (e.closest?.('[data-nt]')) return; for (const a of ATTR) { const x = e.getAttribute?.(a); if (x) { const v = tr(x); if (v && v !== x) e.setAttribute(a, v) } } }
function walk(r) {
  if (r.nodeType === 3) return txt(r);
  if (r.nodeType !== 1 || SKIP.has(r.nodeName)) return;
  att(r);
  const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n;
  while ((n = w.nextNode())) { if (n.nodeType === 3) txt(n); else if (!SKIP.has(n.nodeName)) att(n) }
}
const save = () => { clearTimeout(svT); svT = setTimeout(() => { try { const e = [...dyn.entries()].filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && !isCodeLike(k) && !isCodeLike(v)).slice(-2500); ls('prepd_dyn_' + L, JSON.stringify(Object.fromEntries(e))) } catch { } }, 1000) };
const sched = () => { clearTimeout(tmr); tmr = setTimeout(flush, Math.max(250, backoffUntil - Date.now())) };
export function forgetDynamic() {
  gen++; dyn = new Map(); out.clear(); need.clear(); bad.clear(); tries.clear(); backoffUntil = 0;
  clearTimeout(svT); clearTimeout(tmr); svT = 0; tmr = 0;
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('prepd_dyn_')) localStorage.removeItem(k) } } catch { }
}
async function flush() {
  if (L === 'en' || !rdy || !need.size) return;
  if (Date.now() < backoffUntil) { sched(); return; }
  const g = gen, b = [...need].slice(0, 40); b.forEach(x => need.delete(x));
  try {
    const r = await T.run(b, L);
    if (g !== gen) return;
    b.forEach((x, i) => { const v = r[i]; if (v && typeof v === 'string' && !isCodeLike(v)) { dyn.set(x, v); tries.delete(x) } else bad.add(x) });
    backoffUntil = 0; save(); walk(document.body);
  } catch {
    if (g !== gen) return;
    // Keep the untranslated text and retry after 12 seconds; only give up after three failures.
    for (const x of b) { const n = (tries.get(x) || 0) + 1; if (n >= 3) bad.add(x); else { tries.set(x, n); need.add(x) } }
    backoffUntil = Date.now() + 12000;
    if (need.size) sched();
    return;
  }
  if (need.size) sched();
}
function applyCatalog(json) {
  const u = json && typeof json === 'object' && json.ui && typeof json.ui === 'object' ? json.ui : {};
  map = new Map(Object.entries(u).filter(([k, v]) => typeof v === 'string' && v && !k.includes('{')));
  pats = Object.entries(u).filter(([k, v]) => typeof v === 'string' && v && k.includes('{')).map(([k, v]) => [new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, '(.+?)') + '$'), v, [...k.matchAll(/\{(\w+)\}/g)].map(m => m[1])]);
}
export function startTranslate(cb) {
  if (L === 'en') return Promise.resolve('none');
  if (!T.has(L)) return Promise.resolve('none');
  if (rdy) return Promise.resolve('ok');
  return loading || (loading = T.load(L, cb).then(() => { rdy = true; loading = null; flush(); return 'ok' }, () => { loading = null; return 'fail' }));
}
const UNIT_PC = {
  en: ['pc', 'pcs'], zh: ['个', '个'], hi: ['टुकड़ा', 'टुकड़े'],
  es: ['pieza', 'piezas'], ar: ['قطعة', 'قطع'], fr: ['pièce', 'pièces']
};
export function unitText(unit, count) {
  if (unit !== 'pcs') return unit;
  const one = Number(count) === 1;
  const key = one ? 'pc' : 'pcs';
  const fallback = (UNIT_PC[L] || UNIT_PC.en)[one ? 0 : 1];
  return map.get(key) ?? fallback;
}
export function catalogText(json, text) {
  const u = json && typeof json === 'object' && json.ui && typeof json.ui === 'object' ? json.ui : {};
  const k = String(text ?? '').trim();
  if (Object.prototype.hasOwnProperty.call(u, k) && typeof u[k] === 'string' && u[k]) return u[k];
  for (const [key, val] of Object.entries(u)) {
    if (typeof val !== 'string' || !val || !key.includes('{')) continue;
    const names = [...key.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
    const re = new RegExp('^' + key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, '(.+?)') + '$');
    const m = re.exec(k);
    if (m) return val.replace(/\{(\w+)\}/g, (_, n) => { const i = names.indexOf(n); return i >= 0 ? m[i + 1] : '' });
  }
  return text;
}
export function trCached(a) {
  if (L === 'en') return a;
  const o = [];
  for (const x of a) {
    const raw = String(x).trim();
    if (isCodeLike(raw)) { o.push(x); continue; }
    const { t, n } = tpl(raw);
    if (!t || !/\p{L}{2}/u.test(t) || bad.has(t)) { o.push(x); continue }
    const v = dyn.get(t); if (v === undefined) return null;
    const r = n.length ? fill(v, n) : v;
    if (r) { mark(r); o.push(r) } else o.push(x);
  }
  return o;
}
export async function trList(a) {
  if (L === 'en') return a;
  if (!rdy) { if (loading) { try { await loading } catch { } } if (!rdy) return a }
  const keys = a.map(x => { const raw = String(x).trim(); return { code: isCodeLike(raw), ...tpl(raw) }; });
  const miss = [...new Set(keys.map(k => k.code ? '' : k.t).filter(t => t && !dyn.has(t) && !bad.has(t) && /\p{L}{2}/u.test(t)))];
  const g = gen;
  for (let i = 0; i < miss.length; i += 24) {
    const b = miss.slice(i, i + 24);
    try { const r = await T.run(b, L); if (g !== gen) return a; b.forEach((x, j) => { if (r[j] && typeof r[j] === 'string' && !isCodeLike(r[j])) dyn.set(x, r[j]); else bad.add(x) }) } catch { /* keep the source text; retry next time */ }
  }
  save();
  return a.map((x, i) => {
    if (keys[i].code) return x;
    const { t, n } = keys[i], v = dyn.get(t); if (v === undefined) return x;
    const r = n.length ? fill(v, n) : v; if (!r) return x;
    mark(r); return r;
  });
}
export async function initLang() {
  const s = ls('prepd_lang'); L = byCode(s) ? s : sysL();
  applyDocLang(L);
  if (L === 'en') return;
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
    try {
      const r = await fetch(`lang/${L}.json`, { signal: c.signal });
      cat = r.ok ? await r.json() : {};
    } finally { clearTimeout(t) }
  } catch { cat = {} }
  applyCatalog(cat);
  try { dyn = cleanDyn(JSON.parse(ls('prepd_dyn_' + L) || '{}')) } catch { dyn = new Map }
  if (!obs) {
    obs = 1;
    try {
      new MutationObserver(ms => {
        for (const m of ms) {
          if (m.type === 'childList') m.addedNodes.forEach(walk);
          else if (m.type === 'characterData') txt(m.target);
          else if (m.type === 'attributes') att(m.target);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
    } catch { }
  }
  walk(document.body);
}
