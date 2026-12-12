// intent-engine.js - deterministic intent parser for hands-free cooking assistants.
// Pure ES module. No dependencies, no DOM, no eval, no network, no RegExp at runtime.
// Language data lives in intent-lang-<code>.js, loaded with dynamic import().
// Scoring, benchmark and self tests live in intent-metrics.js and are re-exported here.

import { editDistance, buildFuzzy, fuzzyLookup } from './intent-fuzzy.js';
import { runSelfTests, scoreCorpus, benchmark, loadCorpus } from './intent-metrics.js';

export const VERSION = '1.4.0';

export const INTENTS = Object.freeze([
  'next', 'prev', 'first', 'last', 'goto', 'repeat', 'clarify', 'ingredients', 'ingredient_qty',
  'timer_start', 'timer_stop', 'timer_status', 'temperature', 'duration', 'wait', 'sleep',
  'quit', 'thanks', 'greet', 'affirm', 'deny', 'unknown']);

const INTENT_INDEX = new Map(INTENTS.map((k, i) => [k, i]));
const SEP = '\u0001';
const CLK = '\u0002';
const MAX_CHARS = 300;
const MAX_ALTS = 3;
const MAX_ALSO = 2;
const MAX_CACHE = 64;
const MAX_SECS = 86400;
const DEFAULT_WEIGHT = 2.8;
const CONF_K = 1.7;
const MIN_CONF = 0.55;
const MIN_MARGIN = 0.12;

const now = (typeof performance !== 'undefined' && typeof performance.now === 'function')
  ? () => performance.now()
  : () => Date.now();

const VERBISH = new Set(['next', 'prev', 'first', 'last', 'goto', 'repeat', 'timer_start',
  'timer_stop', 'quit', 'wait', 'sleep', 'thanks', 'greet', 'affirm', 'deny', 'clarify', 'ingredients']);

const LANGS = Object.freeze(['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ru', 'pl', 'uk', 'zh', 'tr', 'sv', 'cs', 'vi']);

function isPunctCp(cp) {
  if (cp === 0x02 || cp === 0x20 || cp === 0x09 || cp === 0x0a || cp === 0x0d) return false;
  if (cp < 0x30) return true;
  if (cp <= 0x39) return false;
  if (cp < 0x41) return true;
  if (cp <= 0x5a) return false;
  if (cp < 0x61) return true;
  if (cp <= 0x7a) return false;
  if (cp < 0xa0) return false;
  if (cp <= 0xbf) return true;
  if (cp >= 0x2000 && cp <= 0x206f) return true;
  if (cp >= 0x2e00 && cp <= 0x2e7f) return true;
  if (cp >= 0x3000 && cp <= 0x303f) return true;
  if (cp >= 0xfe10 && cp <= 0xfe6f) return true;
  if (cp >= 0xff00 && cp <= 0xff20) return true;
  if (cp === 0xfe0f || cp === 0x200d) return true;
  if (cp >= 0x2190 && cp <= 0x21ff) return true;
  if (cp >= 0x2300 && cp <= 0x23ff) return true;
  if (cp >= 0x25a0 && cp <= 0x27bf) return true;
  if (cp >= 0x2b00 && cp <= 0x2bff) return true;
  if (cp >= 0x1f000 && cp <= 0x1faff) return true;
  return false;
}

function isMarkCp(cp) {
  return (cp >= 0x300 && cp <= 0x36f) || (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) || (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe20 && cp <= 0xfe2f);
}

function foldMarks(s) {
  const d = s.normalize('NFD');
  let out = '';
  for (const ch of d) {
    if (isMarkCp(ch.codePointAt(0))) continue;
    out += ch;
  }
  return out.normalize('NFC');
}

function isDigitCh(ch) {
  return ch >= '0' && ch <= '9';
}

function extractClocks(s) {
  let out = '';
  for (let i = 0; i < s.length;) {
    const ch = s[i];
    if (isDigitCh(ch)) {
      let j = i;
      while (j < s.length && isDigitCh(s[j])) j++;
      if (s[j] === ':') {
        let k = j + 1;
        while (k < s.length && isDigitCh(s[k])) k++;
        if (k > j + 1) {
          const a = +s.slice(i, j);
          const b = +s.slice(j + 1, k);
          const secs = b < 60 ? a * 60 + b : a * 3600 + b;
          out += ' ' + CLK + secs + CLK + ' ';
          i = k;
          continue;
        }
      }
      out += s.slice(i, j);
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function isAscii(s) {
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 0x7f) return false;
  return true;
}

export function clean(s) {
  if (typeof s !== 'string') return '';
  // ASCII text needs no normalization work: NFKC and mark folding are identity
  const base = isAscii(s) ? s : s.normalize('NFKC');
  const folded = (isAscii(base) ? base : foldMarks(base)).toLowerCase();
  let out = '';
  for (const ch of folded) {
    const cp = ch.codePointAt(0);
    if (cp === 0x27 || cp === 0x2019 || cp === 0x02bc) continue; // apostrophes join words
    if (isPunctCp(cp)) { out += ' '; continue; }
    out += ch;
  }
  return out;
}

function isCJK(cp) {
  return (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0x3040 && cp <= 0x30ff);
}

function tokenizeRaw(s, pack) {
  const out = [];
  let cur = '';
  const flush = () => { if (cur) { out.push(cur); cur = ''; } };
  for (let i = 0; i < s.length; i++) {
    const cp = s.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    if (cp > 0xffff) i++;
    if (cp === 0x02) {
      flush();
      let j = i + 1;
      let num = '';
      while (j < s.length && s.charCodeAt(j) !== 0x02) { num += s[j]; j++; }
      out.push(CLK + num + CLK);
      i = j;
      continue;
    }
    if (cp === 0x20 || cp === 0x0a || cp === 0x09) { flush(); continue; }
    if (pack.seg === 'zh' && isCJK(cp)) { flush(); out.push(ch); continue; }
    cur += ch;
  }
  flush();
  return out;
}

function segmentCJK(chars, dict) {
  const out = [];
  let i = 0;
  while (i < chars.length) {
    const t = chars[i];
    if (t.length === 1 && isCJK(t.codePointAt(0)) && dict) {
      let best = 1;
      let word = t;
      const maxL = Math.min(dict.maxLen, chars.length - i);
      for (let L = maxL; L >= 2; L--) {
        let w = '';
        for (let k = 0; k < L; k++) w += chars[i + k];
        if (dict.words.has(w)) { best = L; word = w; break; }
      }
      out.push(word);
      i += best;
      continue;
    }
    out.push(t);
    i++;
  }
  return out;
}

function buildDict(strings) {
  const words = new Set();
  let maxLen = 1;
  for (const raw of strings) {
    if (!raw) continue;
    const s = clean(String(raw)).split(' ').join('');
    let run = '';
    const flush = () => {
      if (!run) return;
      const cps = Array.from(run);
      for (let i = 0; i < cps.length; i++) {
        for (let L = 2; L <= 8 && i + L <= cps.length; L++) {
          const w = cps.slice(i, i + L).join('');
          words.add(w);
          if (L > maxLen) maxLen = L;
        }
      }
      if (cps.length > maxLen) maxLen = Math.min(8, cps.length);
      run = '';
    };
    for (const ch of s) {
      if (isCJK(ch.codePointAt(0))) run += ch;
      else flush();
    }
    flush();
  }
  return { words, maxLen };
}

function digitsValue(tok) {
  if (!tok) return null;
  for (let i = 0; i < tok.length; i++) if (!isDigitCh(tok[i])) return null;
  return parseInt(tok, 10);
}

function clockValue(tok) {
  if (tok.length > 2 && tok.charCodeAt(0) === 0x02) {
    const n = Number(tok.slice(1, -1));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function readNumber(tokens, i, cp) {
  const maxN = cp.numMaxN;
  for (let len = Math.min(maxN, tokens.length - i); len >= 1; len--) {
    const key = tokens.slice(i, i + len).join(SEP);
    const v = cp.numMap.get(key);
    if (v !== undefined) return { value: v, len };
  }
  const d = digitsValue(tokens[i]);
  if (d !== null && tokens[i].length <= 4) return { value: d, len: 1 };
  return null;
}

function fractionValue(tok, cp) {
  const f = cp.fracMap.get(tok);
  return f === undefined ? null : f;
}

function evalNumExpr(tokens, from, to, cp) {
  let acc = 0;
  let has = false;
  let connector = false;
  let sawArticle = false;
  for (let i = from; i < to; i++) {
    const t = tokens[i];
    if (cp.connectorSet.has(t)) { connector = true; continue; }
    if (cp.articleSet.has(t)) { sawArticle = true; continue; }
    const f = fractionValue(t, cp);
    if (f !== null) {
      if (connector) acc += f;
      else if (acc >= 2) acc = acc * f;
      else acc += f;
      has = true;
      connector = false;
      continue;
    }
    const n = readNumber(tokens, i, cp);
    if (!n) return has ? { value: acc, used: i } : null;
    if (n.value < 10 && acc >= 20 && acc % 10 === 0 && !connector) acc += n.value;
    else acc += n.value;
    has = true;
    connector = false;
    i += n.len - 1;
  }
  if (!has) return sawArticle ? { value: 1, used: to } : null;
  return { value: acc, used: to };
}

function fractionAfter(tokens, from, cp) {
  let i = from;
  let steps = 0;
  let sawArticle = false;
  while (i < tokens.length && steps < 4) {
    const t = tokens[i];
    if (cp.connectorSet.has(t)) { i++; steps++; continue; }
    if (cp.articleSet.has(t)) { sawArticle = true; i++; steps++; continue; }
    const f = fractionValue(t, cp);
    if (f !== null) return { value: f, next: i + 1 };
    return { value: 0, next: from };
  }
  return { value: 0, next: from };
}

function isNumberish(tok, cp) {
  if (clockValue(tok) !== null) return true;
  if (fractionValue(tok, cp) !== null) return true;
  if (digitsValue(tok) !== null) return true;
  return cp.numMap.has(tok);
}

function findDuration(tokens, cp) {
  let total = 0;
  let first = -1;
  let last = -1;
  let i = 0;
  while (i < tokens.length) {
    const ck = clockValue(tokens[i]);
    if (ck !== null) {
      total += ck;
      if (first < 0) first = i;
      last = i + 1;
      i++;
      continue;
    }
    if (cp.unitMap.has(tokens[i]) &&
      (i === 0 || cp.connectorSet.has(tokens[i - 1]) || cp.articleSet.has(tokens[i - 1]))) {
      const unit = cp.unitMap.get(tokens[i]);
      const fa = fractionAfter(tokens, i + 1, cp);
      total += Math.round((1 + fa.value) * unit);
      if (first < 0) first = i;
      last = Math.max(last, fa.value ? fa.next : i + 1);
      i = fa.value ? fa.next : i + 1;
      continue;
    }
    if (!isNumberish(tokens[i], cp) && !cp.articleSet.has(tokens[i])) { i++; continue; }
    let j = i;
    let ok = true;
    while (j < tokens.length) {
      const t = tokens[j];
      if (isNumberish(t, cp) || cp.connectorSet.has(t) || cp.articleSet.has(t)) { j++; continue; }
      break;
    }
    const unitSecs = cp.unitMap.get(tokens[j]);
    if (unitSecs === undefined) { i++; continue; }
    let expr = evalNumExpr(tokens, i, j, cp);
    if (!expr) { i = j + 1; continue; }
    let value = expr.value;
    const fa = fractionAfter(tokens, j + 1, cp);
    if (fa.value) value += fa.value;
    if (value > 0) {
      total += Math.round(value * unitSecs);
      if (first < 0) first = i;
      last = Math.max(last, fa.value ? fa.next : j + 1);
      i = fa.value ? fa.next : j + 1;
    } else {
      i = j + 1;
    }
  }
  if (!total) return null;
  return { secs: Math.min(total, MAX_SECS), start: first, end: last };
}

function findGotoN(tokens, cp) {
  const cue = cp.stepCueMap;
  const readSlotNumber = (at) => {
    const expr = evalNumExpr(tokens, at, Math.min(tokens.length, at + 4), cp);
    if (expr && expr.value >= 1) return Math.min(99, Math.round(expr.value));
    const n = readNumber(tokens, at, cp);
    return n ? Math.min(99, n.value) : null;
  };
  for (let i = 0; i < tokens.length; i++) {
    if (!cue.has(tokens[i])) continue;
    for (let k = i + 1; k < Math.min(tokens.length, i + 5); k++) {
      const ord = cp.ordMap.get(tokens[k]);
      if (ord !== undefined) return ord;
      if (isNumberish(tokens[k], cp)) {
        const value = readSlotNumber(k);
        if (value !== null) return value;
      }
      const hom = cp.gotoHomoMap.get(tokens[k]);
      if (hom !== undefined) return hom;
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    const ord = cp.ordMap.get(tokens[i]);
    if (ord !== undefined) return ord;
    if (isNumberish(tokens[i], cp)) {
      const unit = cp.unitMap.get(tokens[i + 1]);
      if (unit !== undefined) continue;
      const value = readSlotNumber(i);
      if (value !== null) return value;
    }
  }
  return null;
}

const compileCache = new Map();

function stringsOf(obj) {
  const out = [];
  const push = (v) => { if (typeof v === 'string') out.push(v); };
  const walk = (v) => {
    if (typeof v === 'string') push(v);
    else if (Array.isArray(v)) { for (const x of v) walk(x); }
    else if (v && typeof v === 'object') { for (const k of Object.keys(v)) walk(v[k]); }
  };
  walk(obj);
  return out;
}

function compilePack(pack) {
  if (!pack || !pack.code) throw new Error('invalid language pack');
  const cached = compileCache.get(pack.code);
  if (cached && cached.pack === pack) return cached.cp;
  const t0 = now();

  const cp = { pack, code: pack.code, seg: pack.seg || 'space' };
  let allStrings = [];
  const collect = (obj) => { for (const s of stringsOf(obj)) allStrings.push(s); };
  collect(pack.phrases);
  collect(pack.keywords);
  collect(pack.numbers);
  collect(pack.ordinals);
  collect(pack.units);
  collect(pack.fractions);
  collect(pack.wordExtras || []);
  cp.dict = buildDict(allStrings.concat(pack.dict || []));
  if (pack.seg === 'zh') cp.dict.maxLen = Math.max(2, Math.min(8, cp.dict.maxLen));

  const segRaw = (text) => {
    const rows = [];
    for (const raw of String(text).split('\n')) {
      const toks = tokenizeRaw(clean(raw), cp);
      rows.push(cp.seg === 'zh' ? segmentCJK(toks, cp.dict) : toks);
    }
    return rows.flat();
  };
  cp.seg1 = segRaw;

  // Homophones are applied to pack data and to input, so both sides stay comparable.
  cp.homophoneMap = new Map();
  for (const key of Object.keys(pack.homophones || {})) {
    const from = segRaw(key);
    const to = segRaw(pack.homophones[key]);
    if (from.length === 1 && to.length) cp.homophoneMap.set(from[0], to[0]);
  }
  const seg = (text) => {
    const toks = segRaw(text);
    if (!cp.homophoneMap.size) return toks;
    for (let i = 0; i < toks.length; i++) {
      const hom = cp.homophoneMap.get(toks[i]);
      if (hom !== undefined) toks[i] = hom;
    }
    return toks;
  };

  cp.numMap = new Map();
  cp.numMaxN = 1;
  for (const key of Object.keys(pack.numbers || {})) {
    const toks = seg(key);
    if (!toks.length) continue;
    cp.numMap.set(toks.join(SEP), pack.numbers[key]);
    if (toks.length > cp.numMaxN) cp.numMaxN = toks.length;
  }
  if (cp.numMap.size === 0) cp.numMap.set('0', 0);

  cp.ordMap = new Map();
  for (const key of Object.keys(pack.ordinals || {})) {
    const toks = seg(key);
    if (toks.length) cp.ordMap.set(toks.join(SEP), pack.ordinals[key]);
  }
  cp.fracMap = new Map();
  for (const key of Object.keys(pack.fractions || {})) {
    const toks = seg(key);
    if (toks.length) cp.fracMap.set(toks.join(SEP), pack.fractions[key]);
  }
  cp.unitMap = new Map();
  if (pack.units) {
    for (const unit of Object.keys(pack.units)) {
      const secs = unit === 'hour' ? 3600 : unit === 'min' ? 60 : 1;
      for (const word of pack.units[unit]) {
        const toks = seg(word);
        if (toks.length) cp.unitMap.set(toks.join(SEP), secs);
      }
    }
  }
  cp.connectorSet = new Set();
  for (const w of pack.connectors || []) for (const t of seg(w)) cp.connectorSet.add(t);
  cp.articleSet = new Set();
  for (const w of pack.articles || []) for (const t of seg(w)) cp.articleSet.add(t);
  cp.allSet = new Set();
  for (const w of pack.allWords || []) for (const t of seg(w)) cp.allSet.add(t);
  cp.stepCueMap = new Set();
  for (const w of (pack.stepWords || []).concat(pack.stepHomophones || [])) {
    for (const t of seg(w)) cp.stepCueMap.add(t);
  }
  cp.gotoHomoMap = new Map();
  for (const key of Object.keys(pack.gotoHomophones || {})) {
    const toks = seg(key);
    if (toks.length) cp.gotoHomoMap.set(toks.join(SEP), pack.gotoHomophones[key]);
  }

  const phraseMap = new Map();
  const vocab = [];
  let maxN = 1;
  const addPhrase = (intent, text, weight, isKeyword) => {
    if (!INTENT_INDEX.has(intent)) return;
    const toks = seg(text);
    if (!toks.length) return;
    if (toks.length > 8) return;
    const key = toks.join(SEP);
    let list = phraseMap.get(key);
    if (!list) { list = []; phraseMap.set(key, list); }
    list.push({ intent, w: weight });
    if (toks.length > maxN) maxN = toks.length;
    if (isKeyword && toks.length === 1) vocab.push({ word: key, intent, w: weight });
  };
  const phraseWeight = (intent) => {
    const table = pack.weights || {};
    return table[intent] === undefined ? DEFAULT_WEIGHT : table[intent];
  };
  const keywordWeight = (intent) => {
    const table = pack.keywordWeights || {};
    return table[intent] === undefined ? 1.2 : table[intent];
  };
  for (const intent of Object.keys(pack.phrases || {})) {
    for (const entry of pack.phrases[intent]) {
      if (typeof entry === 'string') addPhrase(intent, entry, phraseWeight(intent), false);
      else addPhrase(intent, entry[0], entry[1], false);
    }
  }
  for (const intent of Object.keys(pack.keywords || {})) {
    for (const entry of pack.keywords[intent]) {
      if (typeof entry === 'string') addPhrase(intent, entry, keywordWeight(intent), true);
      else addPhrase(intent, entry[0], entry[1], true);
    }
  }
  if (!phraseMap.size) throw new Error('empty language pack: ' + pack.code);
  cp.phraseMap = phraseMap;
  cp.maxN = Math.min(6, maxN);
  cp.vocab = vocab;

  cp.fillerMap = new Map();
  cp.fillerMaxN = 1;
  const addFiller = (text, onlyStart) => {
    const toks = segRaw(text); // fillers are raw words: no homophone rewriting here
    if (!toks.length) return;
    const key = toks.join(SEP);
    cp.fillerMap.set(key, { start: !!onlyStart });
    if (toks.length > cp.fillerMaxN) cp.fillerMaxN = Math.min(6, toks.length);
  };
  for (const f of pack.fillers || []) addFiller(f, false);
  for (const w of pack.wake || []) addFiller(w, false);
  if (pack.wakeStart) for (const w of pack.wakeStart) addFiller(w, true);

  cp.negators = new Set();
  for (const w of pack.negators || []) for (const t of seg(w)) cp.negators.add(t);
  cp.conjunctions = new Set();
  for (const w of pack.conjunctions || []) for (const t of seg(w)) cp.conjunctions.add(t);
  cp.protectedSet = new Set();
  for (const w of pack.protectedWords || []) for (const t of seg(w)) cp.protectedSet.add(t);

  cp.wordSet = new Set();
  for (const key of phraseMap.keys()) for (const t of key.split(SEP)) cp.wordSet.add(t);
  for (const key of cp.fillerMap.keys()) for (const t of key.split(SEP)) cp.wordSet.add(t);
  for (const key of cp.numMap.keys()) for (const t of key.split(SEP)) cp.wordSet.add(t);
  for (const key of cp.ordMap.keys()) for (const t of key.split(SEP)) cp.wordSet.add(t);
  for (const t of cp.unitMap.keys()) cp.wordSet.add(t);
  for (const t of cp.fracMap.keys()) cp.wordSet.add(t);
  for (const t of cp.dict.words) cp.wordSet.add(t);
  for (const t of cp.homophoneMap.keys()) cp.wordSet.add(t);
  for (const t of cp.homophoneMap.values()) cp.wordSet.add(t);
  for (const w of pack.wordExtras || []) for (const t of seg(w)) cp.wordSet.add(t);
  for (const t of cp.articleSet) cp.wordSet.add(t);
  for (const t of cp.connectorSet) cp.wordSet.add(t);

  cp.fuzzy = buildFuzzy(cp);
  cp.compileMs = +(now() - t0).toFixed(2);
  compileCache.set(pack.code, { pack, cp });
  return cp;
}

function normalizeTokens(raw, cp) {
  const limited = Array.from(String(raw == null ? '' : raw)).slice(0, MAX_CHARS).join('');
  let s = limited.normalize('NFKC');
  s = foldMarks(s).toLowerCase();
  s = extractClocks(s);
  let out = '';
  for (const ch of s) {
    const cpv = ch.codePointAt(0);
    if (cpv === 0x27 || cpv === 0x2019 || cpv === 0x02bc) continue;
    out += isPunctCp(cpv) ? ' ' : ch;
  }
  let tokens = tokenizeRaw(out, cp);
  if (cp.seg === 'zh') tokens = segmentCJK(tokens, cp.dict);

  const fixed = [];
  for (const tok of tokens) {
    const hom = cp.homophoneMap.get(tok);
    const target = hom === undefined ? tok : hom;
    if (cp.wordSet.has(target) || target.length < 3 || target.charCodeAt(0) === 0x02) {
      fixed.push(target);
      continue;
    }
    let split = null;
    for (let i = 2; i <= target.length - 2; i++) {
      const left = target.slice(0, i);
      const right = target.slice(i);
      if (cp.wordSet.has(left) && cp.wordSet.has(right)) { split = [left, right]; break; }
    }
    if (!split && cp.wordSet.has(target.slice(0, 1))) {
      const right = target.slice(1);
      if (cp.wordSet.has(right)) split = [target.slice(0, 1), right];
    }
    if (split) {
      const fix = (t) => { const h = cp.homophoneMap.get(t); return h === undefined ? t : h; };
      fixed.push(fix(split[0]), fix(split[1]));
    } else fixed.push(target);
  }

  // rejoined words: "repl ay that" -> "replay that", "the fourth" stays apart
  const rejoined = [];
  for (let i = 0; i < fixed.length; i++) {
    const next = fixed[i + 1];
    if (next !== undefined && !(cp.wordSet.has(fixed[i]) && cp.wordSet.has(next))) {
      const joined = fixed[i] + next;
      if (cp.wordSet.has(joined)) { rejoined.push(joined); i++; continue; }
    }
    rejoined.push(fixed[i]);
  }

  const cleaned = [];
  let i = 0;
  while (i < rejoined.length) {
    let hit = 0;
    for (let L = Math.min(cp.fillerMaxN, rejoined.length - i); L >= 1; L--) {
      const key = rejoined.slice(i, i + L).join(SEP);
      const f = cp.fillerMap.get(key);
      if (f && (!f.start || i === 0)) { hit = L; break; }
    }
    if (hit) { i += hit; continue; }
    if (cleaned.length && cleaned[cleaned.length - 1] === rejoined[i]) { i++; continue; }
    cleaned.push(rejoined[i]);
    i++;
  }
  return cleaned;
}

function joinText(tokens, cp) {
  return cp.seg === 'zh' ? tokens.join('') : tokens.join(' ');
}

function overlaps(chosen, start, end) {
  for (const c of chosen) if (start < c.end && end > c.start) return true;
  return false;
}

function prior(intent, ctx) {
  const timers = Array.isArray(ctx.timers) ? ctx.timers : [];
  if (intent === 'timer_stop' || intent === 'timer_status') {
    if (!timers.length) return 0.15;
  }
  if (intent === 'goto') {
    if (!ctx.steps) return 1;
  }
  if (intent === 'clarify' && ctx.lastIntent === 'unknown') return 1.1;
  return 1;
}

function ingredientTokens(name, cp) {
  return cp.seg1(String(name || ''));
}

function pluralEq(a, b) {
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  const strip = (w) => {
    if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
    if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  };
  return strip(a) === strip(b);
}

function matchIngredient(tokens, ctx, cp) {
  const list = Array.isArray(ctx.ingredients) ? ctx.ingredients : [];
  let best = null;
  for (const raw of list) {
    const ingToks = ingredientTokens(raw, cp);
    if (!ingToks.length) continue;
    let hits = 0;
    const head = ingToks[ingToks.length - 1];
    let headHit = false;
    for (const it of ingToks) {
      let found = false;
      for (const tok of tokens) {
        if (pluralEq(tok, it)) { found = true; break; }
        if (it.length >= 5 && tok.length >= 5 && Math.abs(tok.length - it.length) <= 1 &&
          editDistance(tok, it, it.length >= 8 ? 2 : 1) <= (it.length >= 8 ? 2 : 1)) {
          found = true;
          break;
        }
        if (cp.seg === 'zh' && tok.includes(it)) { found = true; break; }
      }
      if (found) { hits++; if (it === head) headHit = true; }
    }
    if (!hits) continue;
    const score = hits / ingToks.length;
    const cand = { name: String(raw), score, headHit, tokens: ingToks.length };
    if (!best) best = cand;
    else if (cand.score > best.score) best = cand;
    else if (cand.score === best.score && cand.headHit !== best.headHit) { if (cand.headHit) best = cand; }
    else if (cand.score === best.score && cand.tokens > best.tokens) best = cand;
  }
  // token containment: "how much butter" matches "unsalted butter" through its head noun
  if (best && (best.score >= 0.6 || best.headHit)) return best.name;
  return null;
}

function timerLabelMatch(tokens, ctx, cp) {
  const timers = Array.isArray(ctx.timers) ? ctx.timers : [];
  for (const timer of timers) {
    const label = String(timer.label || '');
    const lt = ingredientTokens(label, cp).filter((t) => t.length > 1 && !cp.numMap.has(t));
    if (!lt.length) continue;
    let hits = 0;
    for (const t of lt) {
      for (const tok of tokens) {
        if (pluralEq(tok, t) || (t.length >= 5 && editDistance(tok, t, 1) <= 1)) { hits++; break; }
      }
    }
    if (hits / lt.length >= 0.6) return timer;
  }
  return null;
}

function analyze(tokens, ctx, cp) {
  const scores = new Array(INTENTS.length).fill(0);
  const matched = [];
  if (!tokens.length) return { scores, matched, chosen: [], tokens };

  const candidates = [];
  for (let i = 0; i < tokens.length; i++) {
    const maxL = Math.min(cp.maxN, tokens.length - i);
    for (let L = 1; L <= maxL; L++) {
      const key = tokens.slice(i, i + L).join(SEP);
      const entry = cp.phraseMap.get(key);
      if (!entry) continue;
      for (const e of entry) {
        candidates.push({ intent: e.intent, w: e.w, start: i, end: i + L, len: L, key, fuzzy: false });
      }
    }
  }

  const exactStarts = new Set();
  for (const c of candidates) if (c.len === 1) exactStarts.add(c.start);
  for (let i = 0; i < tokens.length; i++) {
    if (exactStarts.has(i)) continue;
    const tok = tokens[i];
    if (tok.length < 5 || tok.charCodeAt(0) === 0x02) continue;
    if (cp.protectedSet.has(tok)) continue;
    const f = fuzzyLookup(tok, cp);
    if (!f) continue;
    candidates.push({
      intent: f.intent, w: f.w * 0.55, start: i, end: i + 1, len: 1, key: f.word, fuzzy: true,
    });
  }

  candidates.sort((a, b) => (b.len - a.len) || (b.w - a.w) || (a.start - b.start) ||
    (a.intent < b.intent ? -1 : a.intent > b.intent ? 1 : 0));

  const chosen = [];
  for (const c of candidates) {
    if (overlaps(chosen, c.start, c.end)) continue;
    chosen.push(c);
  }

  let covered = 0;
  let otherCommand = false;
  for (const c of chosen) {
    let negated = false;
    if (!cp.negators.has(tokens[c.start])) {
      for (let k = Math.max(0, c.start - 3); k < c.start; k++) {
        if (cp.negators.has(tokens[k])) { negated = true; break; }
      }
    }
    c.negated = negated;
    if (negated) {
      matched.push({ phrase: c.key.split(SEP).join(' '), intent: c.intent, w: 0, negated: true, start: c.start });
      continue;
    }
    if (c.len >= 2 && c.intent !== 'deny' && c.intent !== 'affirm') otherCommand = true;
    covered += c.len;
    matched.push({
      phrase: c.key.split(SEP).join(' '),
      intent: c.intent,
      w: +c.w.toFixed(2),
      negated: false,
      fuzzy: c.fuzzy,
      start: c.start,
    });
  }

  // "no, go back" - a leading no/yes is discourse, not the command itself.
  // A short phrase inside a long utterance is weaker evidence than a full-utterance match.
  for (const c of chosen) {
    if (c.negated) continue;
    let w = c.w * (0.45 + 0.55 * (c.len / tokens.length));
    if ((c.intent === 'deny' || c.intent === 'affirm') && c.start === 0 &&
      tokens.length >= 3 && otherCommand) w *= 0.25;
    scores[INTENT_INDEX.get(c.intent)] += w;
  }
  matched.sort((a, b) => (a.start - b.start));

  const coverage = tokens.length ? covered / tokens.length : 0;
  const factor = coverage >= 0.6 ? 1.3 : 1;
  for (let k = 0; k < scores.length; k++) {
    if (!scores[k]) continue;
    scores[k] *= factor;
    if (VERBISH.has(INTENTS[k])) {
      for (const c of chosen) {
        if (c.intent === INTENTS[k] && !c.negated && c.start === 0) { scores[k] += 0.45; break; }
      }
    }
    scores[k] *= prior(INTENTS[k], ctx);
  }

  // implicit duration command: "ten minutes" starts a timer when nothing else fits
  if (Math.max(...scores) < 2.0) {
    const dur = findDuration(tokens, cp);
    if (dur && dur.secs > 0) {
      const span = dur.end - dur.start;
      if (span / tokens.length >= 0.6) {
        scores[INTENT_INDEX.get('timer_start')] += 2.6 * factor;
      }
    }
  }

  // a step number and a matched timer label are strong, unambiguous evidence
  const gotoScore = scores[INTENT_INDEX.get('goto')];
  if (gotoScore > 0 && findGotoN(tokens, cp) !== null) scores[INTENT_INDEX.get('goto')] += 1.1;
  const stopScore = scores[INTENT_INDEX.get('timer_stop')];
  if (stopScore > 0 && timerLabelMatch(tokens, ctx, cp)) scores[INTENT_INDEX.get('timer_stop')] += 1.0;
  const qtyScore = scores[INTENT_INDEX.get('ingredient_qty')];
  if (qtyScore > 0 && matchIngredient(tokens, ctx, cp)) scores[INTENT_INDEX.get('ingredient_qty')] += 1.2;
  const startScore = scores[INTENT_INDEX.get('timer_start')];
  if (startScore > 0 && findDuration(tokens, cp)) scores[INTENT_INDEX.get('timer_start')] += 1.0;

  return { scores, matched, chosen, tokens };
}

function rankScores(scores) {
  const rows = [];
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] <= 0) continue;
    rows.push({ intent: INTENTS[i], conf: +(scores[i] / (scores[i] + CONF_K)).toFixed(4) });
  }
  rows.sort((a, b) => (b.conf - a.conf) || (a.intent < b.intent ? -1 : 1));
  return rows;
}

function ctxSignature(ctx) {
  if (!ctx || typeof ctx !== 'object') return '';
  const timers = Array.isArray(ctx.timers) ? ctx.timers : [];
  let s = 'l' + (ctx.lang || '') + ';s' + (ctx.step === undefined ? '' : ctx.step) +
    ';n' + (ctx.steps === undefined ? '' : ctx.steps) + ';i' +
    (Array.isArray(ctx.ingredients) ? ctx.ingredients.join('|') : '') +
    ';p' + (ctx.lastIntent || '') + ';t';
  for (const t of timers) {
    s += (t && t.id !== undefined ? t.id : '') + ',' +
      (t && t.label ? t.label : '') + ',' +
      (t && t.secsLeft !== undefined ? t.secsLeft : '') + ';';
  }
  return s;
}

function blankResult(lang, text) {
  return {
    intent: 'unknown', conf: 0, slots: {}, alts: [], also: [], lang, text: text || '', ms: 0,
  };
}

function slotsFor(intent, tokens, ctx, cp, n, ingredient) {
  const slots = {};
  switch (intent) {
    case 'goto':
      if (n !== null && n !== undefined) slots.n = n;
      break;
    case 'timer_start': {
      const dur = findDuration(tokens, cp);
      if (dur) slots.secs = dur.secs;
      break;
    }
    case 'timer_stop': {
      if (cp.allSet.size) {
        let all = false;
        for (const t of tokens) if (cp.allSet.has(t)) { all = true; break; }
        if (all) { slots.which = 'all'; break; }
      }
      const timer = timerLabelMatch(tokens, ctx, cp);
      const count = Array.isArray(ctx.timers) ? ctx.timers.length : 0;
      slots.which = timer ? 'one' : (count > 1 ? 'all' : 'one');
      break;
    }
    case 'ingredients': {
      let all = false;
      if (cp.allSet.size) {
        for (const t of tokens) if (cp.allSet.has(t)) { all = true; break; }
      }
      slots.scope = all ? 'all' : 'step';
      break;
    }
    case 'ingredient_qty':
      slots.ing = ingredient;
      break;
    default:
      break;
  }
  return slots;
}

function analyzeCommand(tokens, ctx, cp) {
  const res = analyze(tokens, ctx, cp);
  const ranked = rankScores(res.scores);
  let intent = 'unknown';
  let conf = 0;
  let slots = {};
  let ingredient = null;

  if (ranked.length) {
    const first = ranked[0];
    const second = ranked[1];
    const margin = second ? first.conf - second.conf : first.conf;
    let ok = first.conf >= MIN_CONF && margin >= MIN_MARGIN;
    let winner = first.intent;

    if (winner === 'ingredient_qty') {
      ingredient = matchIngredient(tokens, ctx, cp);
      if (!ingredient) {
        if (first.conf < MIN_CONF + 0.07) {
          ok = false;
        } else {
          const alt = ranked.find((r) => r.intent === 'ingredients');
          winner = 'ingredients';
          conf = alt ? Math.max(alt.conf, first.conf) : first.conf;
          slots = slotsFor('ingredients', tokens, ctx, cp, null, null);
          return { intent: winner, conf: +conf.toFixed(2), slots, ranked, matched: res.matched };
        }
      }
    }

    if (winner === 'goto') {
      const n = findGotoN(tokens, cp);
      if (n === null) {
        ok = false;
      } else {
        slots.n = n;
        if (ctx.steps && n > ctx.steps) ok = false;
      }
    }

    if (winner === 'timer_stop' || winner === 'timer_status') {
      const timers = Array.isArray(ctx.timers) ? ctx.timers : [];
      if (!timers.length) ok = false;
    }

    if (ok) {
      intent = winner;
      conf = first.conf;
      slots = slotsFor(winner, tokens, ctx, cp, winner === 'goto' ? findGotoN(tokens, cp) : null, ingredient);
      if (winner === 'timer_start' && slots.secs === undefined) {
        const dur = findDuration(tokens, cp);
        if (dur) slots.secs = dur.secs;
      }
    } else {
      intent = 'unknown';
      conf = +Math.max(0, Math.min(1, 1 - first.conf)).toFixed(2);
      slots = {};
    }
  }

  return { intent, conf, slots, ranked, matched: res.matched };
}

function buildResult(parsed, lang, text, elapsed, explain) {
  const alts = [];
  for (const row of parsed.ranked) {
    if (alts.length >= MAX_ALTS) break;
    if (row.intent === parsed.intent) continue;
    alts.push({ intent: row.intent, conf: +row.conf.toFixed(2) });
  }
  const result = {
    intent: parsed.intent,
    conf: parsed.conf,
    slots: parsed.slots,
    alts,
    also: [],
    lang,
    text,
    ms: +elapsed.toFixed(3),
  };
  if (explain) {
    const scores = {};
    for (const row of parsed.ranked) scores[row.intent] = +(row.conf).toFixed(3);
    result.scores = scores;
    result.matched = parsed.matched;
    result.normalized = text;
  }
  return result;
}

function splitSegments(tokens, cp) {
  if (!cp.conjunctions.size || tokens.length < 3) return null;
  const parts = [];
  let cur = [];
  let cuts = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (cp.conjunctions.has(t) && cur.length && i + 1 < tokens.length) {
      const prev = tokens[i - 1];
      const next = tokens[i + 1];
      const numericRun = (cp.numMap.has(prev) || digitsValue(prev) !== null) &&
        (cp.fracMap.has(next) || cp.articleSet.has(next) || cp.numMap.has(next));
      const unitAhead = cp.unitMap.has(next);
      if (!numericRun && !unitAhead && !cp.unitMap.has(prev)) {
        parts.push(cur);
        cur = [];
        cuts++;
        continue;
      }
    }
    cur.push(t);
  }
  if (cur.length) parts.push(cur);
  if (!cuts || parts.length < 2) return null;
  return parts;
}

export function createEngine(options = {}) {
  const state = {
    lang: '',
    cp: null,
    loadPromise: null,
    cache: new Map(),
    cacheHits: 0,
    cacheMisses: 0,
    loadingLang: null,
    lastError: null,
  };

  function cacheGet(key) {
    const hit = state.cache.get(key);
    if (hit === undefined) { state.cacheMisses++; return null; }
    state.cacheHits++;
    state.cache.delete(key);
    state.cache.set(key, hit);
    return hit;
  }

  function cacheSet(key, value) {
    if (state.cache.has(key)) state.cache.delete(key);
    state.cache.set(key, value);
    if (state.cache.size > MAX_CACHE) {
      const oldest = state.cache.keys().next().value;
      state.cache.delete(oldest);
    }
  }

  async function setLang(code) {
    const target = String(code || 'en').toLowerCase();
    if (state.lang === target && state.cp) return;
    if (state.loadPromise && state.loadingLang === target) return state.loadPromise;
    if (!LANGS.includes(target)) throw new Error('unsupported language: ' + target);
    const load = import('./intent-lang-' + target + '.js').then((mod) => {
      const pack = mod && (mod.default || mod.pack);
      if (!pack) throw new Error('language pack has no default export: ' + target);
      state.cp = compilePack(pack);
      state.lang = target;
      state.cache.clear();
      state.loadPromise = null;
      state.loadingLang = null;
    }, (err) => {
      state.loadPromise = null;
      state.loadingLang = null;
      throw err;
    });
    state.loadingLang = target;
    state.loadPromise = load;
    return load;
  }

  function understand(text, ctx) {
    const t0 = now();
    let safeCtx = ctx && typeof ctx === 'object' ? ctx : {};
    let cp = state.cp;
    let lang = state.lang || String(options.lang || 'en');
    try {
      if (!cp) return blankResult(lang, '');
      if (typeof text !== 'string' || !text) {
        const empty = blankResult(lang, '');
        empty.ms = +(now() - t0).toFixed(3);
        return empty;
      }
      const tokens = normalizeTokens(text, cp);
      const normalized = joinText(tokens, cp);
      if (!tokens.length) {
        const empty = blankResult(lang, normalized);
        empty.ms = +(now() - t0).toFixed(3);
        return empty;
      }
      const key = lang + SEP + normalized + SEP + ctxSignature({ ...safeCtx, lang });
      const cached = cacheGet(key);
      if (cached) {
        const out = { ...cached, slots: { ...cached.slots }, alts: cached.alts.map((a) => ({ ...a })), also: cached.also.slice() };
        out.ms = +(now() - t0).toFixed(3);
        return out;
      }

      const segments = splitSegments(tokens, cp);
      let primary = null;
      let rest = [];
      if (segments) {
        const parsedSegs = segments.map((seg) => analyzeCommand(seg, safeCtx, cp));
        if (parsedSegs[0] && parsedSegs[0].intent !== 'unknown') {
          primary = parsedSegs[0];
          rest = parsedSegs.slice(1).filter((p) => p.intent !== 'unknown').slice(0, MAX_ALSO);
        }
      }
      const parsed = primary || analyzeCommand(tokens, safeCtx, cp);
      const textOut = joinText(tokens, cp);
      const result = buildResult(parsed, lang, textOut, now() - t0, false);
      if (rest.length) {
        result.also = rest.map((p) => ({
          intent: p.intent,
          conf: +p.conf.toFixed(2),
          slots: { ...p.slots },
        }));
      }
      cacheSet(key, { ...result, ms: 0 });
      return result;
    } catch (err) {
      state.lastError = err && err.message ? err.message : String(err);
      const safe = blankResult(lang, '');
      safe.ms = +(now() - t0).toFixed(3);
      return safe;
    }
  }

  function explain(text, ctx) {
    const t0 = now();
    try {
      const cp = state.cp;
      const lang = state.lang || String(options.lang || 'en');
      if (!cp || typeof text !== 'string' || !text) {
        const base = understand(text, ctx);
        return { ...base, scores: {}, matched: [], normalized: base.text };
      }
      const tokens = normalizeTokens(text, cp);
      const normalized = joinText(tokens, cp);
      const safeCtx = ctx && typeof ctx === 'object' ? ctx : {};
      let parsed = analyzeCommand(tokens, safeCtx, cp);
      let rest = [];
      const segments = splitSegments(tokens, cp);
      if (segments) {
        const segs = segments.map((seg) => analyzeCommand(seg, safeCtx, cp));
        if (segs[0] && segs[0].intent !== 'unknown') {
          parsed = segs[0];
          rest = segs.slice(1).filter((p) => p.intent !== 'unknown').slice(0, MAX_ALSO);
        }
      }
      const result = buildResult(parsed, lang, normalized, now() - t0, true);
      result.also = rest.map((p) => ({ intent: p.intent, conf: +p.conf.toFixed(2), slots: { ...p.slots } }));
      return result;
    } catch (err) {
      state.lastError = err && err.message ? err.message : String(err);
      const safe = blankResult(state.lang || 'en', '');
      return { ...safe, scores: {}, matched: [], normalized: '', ms: +(now() - t0).toFixed(3) };
    }
  }

  function stats() {
    return {
      lang: state.lang, loaded: !!state.cp, cacheSize: state.cache.size,
      hits: state.cacheHits, misses: state.cacheMisses,
      compileMs: state.cp ? state.cp.compileMs : null,
      lastError: state.lastError,
    };
  }

  void setLang(String(options.lang || 'en')).catch(() => {});

  return {
    VERSION,
    INTENTS,
    lang: () => state.lang,
    loaded: () => !!state.cp,
    setLang,
    understand,
    explain,
    stats,
  };
}

export { runSelfTests, scoreCorpus, benchmark, loadCorpus };

export default {
  VERSION, INTENTS, createEngine, runSelfTests, scoreCorpus, benchmark, loadCorpus,
};
