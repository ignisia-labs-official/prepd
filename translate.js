// On-device translation for the six supported languages. Each uses a compact English-to-target
// Opus model (~75–100 MB) instead of a large multilingual model, so downloads and runs are reliable.
const O = {
  zh: ['Xenova/opus-mt-en-zh', ''],
  hi: ['Xenova/opus-mt-en-hi', ''],
  es: ['Xenova/opus-mt-en-es', ''],
  ar: ['Xenova/opus-mt-en-ar', ''],
  fr: ['Xenova/opus-mt-en-fr', '']
};
const NOSP = new Set(['zh']);
let W = null, seq = 0; const pend = new Map();
const wk = () => {
  if (W) return W;
  W = new Worker('translate-worker.js', { type: 'module' });
  W.onmessage = e => { const d = e.data, p = pend.get(d.id); if (!p) return; if (d.t === 'p') { p.cb && p.cb(d.p); return } pend.delete(d.id); d.t === 'e' ? p.rej(new Error(d.m)) : p.res(d) };
  W.onerror = () => { for (const p of pend.values()) p.rej(new Error('translate')); pend.clear(); try { W.terminate() } catch { } W = null };
  return W;
};
const rpc = (m, cb) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej, cb }); try { wk().postMessage({ id, ...m }) } catch (e) { pend.delete(id); rej(e) } });
export const has = c => !!O[c];
export async function load(c, cb) {
  if (!O[c]) throw new Error('unsupported');
  await rpc({ op: 'init', cands: [{ id: O[c][0] }] }, cb);
}
export async function run(texts, c) {
  const o = O[c];
  if (!o) return texts;
  return (await rpc({ op: 'tr', texts, prefix: o[1], sep: NOSP.has(c) ? '' : ' ' })).r;
}
