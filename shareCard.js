// shareCard.js
// Draws the 9:16 share card for "My 2026 in Prepd" from the review numbers, then hands
// it to the browser share sheet when available or falls back to a plain PNG download.
import { curLang, isRtl, catalogText } from './i18n.js';

const W = 1080, H = 1920, FILE = 'my-2026-in-prepd.png';
// The app's language catalog, preloaded so a tap on Share can call the share sheet at once.
let catalog = null, catalogLang = '';
export function preloadCardCatalog() {
  const lang = curLang();
  if (catalog && catalogLang === lang) return Promise.resolve(catalog);
  catalogLang = lang;
  if (lang === 'en') { catalog = { ui: {} }; return Promise.resolve(catalog); }
  return fetch(`lang/${lang}.json`).then(r => r.ok ? r.json() : { ui: {} }).then(j => {
    if (catalogLang === lang) catalog = j && typeof j === 'object' ? j : { ui: {} };
    return catalog;
  }).catch(() => (catalog = { ui: {} }));
}
const t = s => catalog ? catalogText(catalog, s) : String(s);
const css = (name, fallback) => { try { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fallback } catch { return fallback } };
const monthName = (month, year, lang) => new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString(lang, { month: 'long', timeZone: 'UTC' });

export function cardModel(data) {
  const m = data.topMonth;
  return {
    title: t('My 2026 in Prepd'),
    brand: 'Prepd',
    site: 'go-prepd.vercel.app',
    rtl: isRtl(curLang()),
    stats: data.stats.map(s => ({ value: String(s.value), label: t(s.label) })),
    top: m ? {
      label: t('Cooked the most in'),
      month: monthName(m.month, data.year, curLang()),
      note: t(m.meals === 1 ? '1 meal marked eaten' : `${m.meals} meals marked eaten`)
    } : null
  };
}

export function drawYearCard(canvas, data) {
  const model = cardModel(data);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const col = {
    bg: css('--bg', '#ffffff'), card: css('--card', '#ffffff'), ink: css('--ink', '#2a1517'), mute: css('--mute', '#8d7276'),
    acc: css('--acc', '#ff4d3d'), accT: css('--accT', '#fff0ee'), line: css('--line', '#f3e1e0')
  };
  const rtl = model.rtl;
  const F = (px, w = 700) => `${w} ${px}px ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif`;
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  const wrap = (text, maxW) => {
    const words = String(text).split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  };
  // Background wash in the app theme colours.
  ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, col.accT); g.addColorStop(.55, col.bg); g.addColorStop(1, col.bg);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Rounded card.
  const cx = 66, cy = 96, cw = W - 132, ch = H - 192, pad = 74;
  ctx.save(); ctx.shadowColor = 'rgba(60,10,10,.18)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
  rr(cx, cy, cw, ch, 64); ctx.fillStyle = col.card; ctx.fill(); ctx.restore();
  rr(cx, cy, cw, ch, 64); ctx.strokeStyle = col.line; ctx.lineWidth = 4; ctx.stroke();
  ctx.direction = rtl ? 'rtl' : 'ltr';
  const edge = rtl ? cx + cw - pad : cx + pad, align = rtl ? 'right' : 'left';
  // Brand row.
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = col.acc; ctx.font = F(54, 850); ctx.fillText(model.brand, edge, cy + 116);
  ctx.fillStyle = col.acc; ctx.beginPath(); ctx.arc(rtl ? cx + pad + 22 : cx + cw - pad - 22, cy + 96, 16, 0, Math.PI * 2); ctx.fill();
  // Title, shrunk to fit if a translation is long.
  ctx.textAlign = 'center'; ctx.fillStyle = col.ink;
  let ts = 96; ctx.font = F(ts, 850);
  while (ctx.measureText(model.title).width > cw - pad * 2 && ts > 40) { ts -= 2; ctx.font = F(ts, 850) }
  ctx.fillText(model.title, W / 2, cy + 258);
  ctx.fillStyle = col.acc; rr(W / 2 - 58, cy + 300, 116, 10, 5); ctx.fill();
  // Bottom blocks: footer, then the month highlight, then the stats.
  const footerTop = cy + ch - 200;
  const monthH = model.top ? 176 : 0, monthGap = model.top ? 34 : 0;
  const monthTop = footerTop - monthGap - monthH;
  if (model.top) {
    const bx = cx + 60, bw = cw - 120;
    rr(bx, monthTop, bw, monthH, 40); ctx.fillStyle = col.accT; ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = col.mute; ctx.font = F(32, 700); ctx.fillText(model.top.label, W / 2, monthTop + 48);
    ctx.fillStyle = col.acc; ctx.font = F(66, 850); ctx.fillText(model.top.month, W / 2, monthTop + 116);
    ctx.fillStyle = col.mute; ctx.font = F(30, 600); ctx.fillText(model.top.note, W / 2, monthTop + 156);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = col.acc; ctx.font = F(46, 850); ctx.fillText(model.brand, W / 2, footerTop + 72);
  ctx.fillStyle = col.mute; ctx.font = F(34, 600); ctx.fillText(model.site, W / 2, footerTop + 124);
  // Stat rows.
  const top0 = cy + 370, bottom0 = model.top ? monthTop - 22 : footerTop - 24;
  const rows = model.stats, n = rows.length;
  const rowH = n ? Math.min(198, Math.floor((bottom0 - top0) / n)) : 0, y0 = top0 + Math.max(0, Math.floor((bottom0 - top0 - rowH * n) / 2));
  const numX = edge, labX = rtl ? cx + cw - pad - 292 : cx + pad + 292, labW = cw - pad * 2 - 292;
  rows.forEach((s, i) => {
    const mid = y0 + i * rowH + rowH / 2;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillStyle = col.acc;
    let ns = 88; ctx.font = F(ns, 850);
    while (ctx.measureText(s.value).width > 240 && ns > 44) { ns -= 2; ctx.font = F(ns, 850) }
    ctx.fillText(s.value, numX, mid + 2);
    ctx.fillStyle = col.ink; ctx.font = F(42, 700);
    const lines = wrap(s.label, labW), lh = 50, sy = mid - ((lines.length - 1) * lh) / 2;
    lines.forEach((ln, k) => ctx.fillText(ln, labX, sy + k * lh));
    if (i < n - 1) { ctx.strokeStyle = col.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + pad, y0 + (i + 1) * rowH); ctx.lineTo(cx + cw - pad, y0 + (i + 1) * rowH); ctx.stroke() }
  });
  return model;
}

// PNG bytes, built synchronously so a tap keeps its user activation for the share sheet.
export function yearCardBlob(data) {
  const canvas = document.createElement('canvas');
  drawYearCard(canvas, data);
  const url = canvas.toDataURL('image/png'), i = url.indexOf(','), bin = atob(url.slice(i + 1)), bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return new Blob([bytes], { type: 'image/png' });
}

export async function shareYearCard(data) {
  const blob = yearCardBlob(data);
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const file = typeof File === 'function' ? new File([blob], FILE, { type: 'image/png' }) : null;
  if (file && nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    try { await nav.share({ files: [file], title: t('My 2026 in Prepd') }); return 'shared' }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled' }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = FILE; a.rel = 'noopener'; a.style.display = 'none';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url) } catch { } }, 4000);
  return 'downloaded';
}
