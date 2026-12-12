// intent-fuzzy.js - STT repair: edit distance and conservative vocabulary lookup.
// Used by intent-engine.js; kept separate to hold the parser core under its size budget.

export function editDistance(a, b, max) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let prev = new Array(lb + 1);
  let cur = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      let v = prev[j - 1] + cost;
      const del = prev[j] + 1;
      if (del < v) v = del;
      const ins = cur[j - 1] + 1;
      if (ins < v) v = ins;
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    const tmp = prev; prev = cur; cur = tmp;
  }
  return prev[lb];
}

function delKeys(word) {
  const out = [];
  for (let i = 0; i < word.length; i++) out.push(word.slice(0, i) + word.slice(i + 1));
  return out;
}

export function buildFuzzy(cp) {
  const words = [];
  const seen = new Set();
  for (const entry of cp.vocab) {
    if (seen.has(entry.word)) continue;
    seen.add(entry.word);
    words.push(entry);
  }
  const delMap = new Map();
  const byLen = new Map();
  for (const entry of words) {
    const w = entry.word;
    if (w.length < 5) continue;
    if (!byLen.has(w.length)) byLen.set(w.length, []);
    byLen.get(w.length).push(entry);
    for (const key of delKeys(w)) {
      let bucket = delMap.get(key);
      if (!bucket) { bucket = []; delMap.set(key, bucket); }
      bucket.push(entry);
    }
  }
  return { delMap, byLen, words };
}

export function fuzzyLookup(tok, cp) {
  const len = tok.length;
  if (len < 5) return null;
  const fz = cp.fuzzy;
  if (!fz) return null;
  const ok = (entry) => Math.abs(entry.word.length - len) <= 1 &&
    editDistance(tok, entry.word, len >= 8 ? 2 : 1) <= (len >= 8 ? 2 : 1);
  for (const key of delKeys(tok)) {
    const bucket = fz.delMap.get(key);
    if (!bucket) continue;
    let best = null;
    for (const entry of bucket) {
      if (cp.wordSet.has(tok)) continue;
      if (!ok(entry)) continue;
      if (!best || entry.word.length > best.word.length) best = entry;
    }
    if (best) return best;
  }
  if (len >= 8) {
    for (let L = len - 2; L <= len + 2; L++) {
      const bucket = fz.byLen.get(L);
      if (!bucket) continue;
      let best = null;
      for (const entry of bucket) {
        if (cp.wordSet.has(tok)) continue;
        if (editDistance(tok, entry.word, 2) !== 2) continue;
        if (!best || entry.word.length > best.word.length) best = entry;
      }
      if (best) return best;
    }
  }
  return null;
}

export default { editDistance, buildFuzzy, fuzzyLookup };
