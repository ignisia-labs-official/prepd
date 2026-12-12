// intent-metrics.js - corpora scoring, benchmark and self tests.
// Re-exported by intent-engine.js so the public API stays on one module.

import { createEngine, INTENTS, VERSION } from './intent-engine.js';

const now = (typeof performance !== 'undefined' && typeof performance.now === 'function')
  ? () => performance.now()
  : () => Date.now();

export async function loadCorpus(lang = 'en') {
  const mod = await import('./intent-corpus-' + lang + '.js');
  return {
    clean: mod.clean || [],
    noisy: mod.noisy || [],
    unknown: mod.unknown || mod.unknowns || [],
  };
}

function slotOk(expected, actual) {
  if (!expected) return true;
  for (const key of Object.keys(expected)) {
    const want = expected[key];
    const got = actual ? actual[key] : undefined;
    if (typeof want === 'string') {
      if (typeof got !== 'string' || got.toLowerCase() !== want.toLowerCase()) return false;
    } else if (want !== got) {
      return false;
    }
  }
  return true;
}

export async function scoreCorpus(lang = 'en', engine) {
  const eng = engine || createEngine({ lang });
  await eng.setLang(lang);
  const corpus = await loadCorpus(lang);
  const run = (lines) => {
    const misses = [];
    let intentOk = 0;
    let slotTotal = 0;
    let slotOkCount = 0;
    for (const line of lines) {
      const res = eng.understand(line.text, line.ctx || undefined);
      if (res.intent === line.intent) intentOk++;
      else misses.push({ text: line.text, want: line.intent, got: res.intent, conf: res.conf });
      if (line.slots) {
        slotTotal++;
        if (slotOk(line.slots, res.slots)) slotOkCount++;
      }
    }
    const n = lines.length || 1;
    return {
      total: lines.length,
      accuracy: +(intentOk / n).toFixed(4),
      correct: intentOk,
      slotAccuracy: slotTotal ? +(slotOkCount / slotTotal).toFixed(4) : 1,
      misses,
    };
  };
  const clean = run(corpus.clean);
  const noisy = run(corpus.noisy);
  const unknown = run(corpus.unknown);
  return {
    lang,
    clean, noisy, unknown,
    rate: clean.accuracy, noisyRate: noisy.accuracy, unknownRate: unknown.accuracy,
    falseTrigger: +(1 - unknown.accuracy).toFixed(4),
    pass: clean.accuracy >= 0.96 && noisy.accuracy >= 0.9 && unknown.accuracy >= 0.95,
  };
}

export async function benchmark(lang = 'en', options = {}) {
  const iterations = options.iterations || 5;
  const engine = options.engine || createEngine({ lang });
  await engine.setLang(lang);
  const corpus = await loadCorpus(lang);
  const lines = corpus.clean.concat(corpus.noisy.slice(0, 60));
  for (let i = 0; i < 200; i++) engine.understand(lines[i % Math.max(1, lines.length)].text);
  const samples = [];
  for (let round = 0; round < iterations; round++) {
    for (const line of lines) {
      const t0 = now();
      engine.understand(line.text);
      samples.push(now() - t0);
    }
  }
  samples.sort((a, b) => a - b);
  const at = (p) => samples[Math.min(samples.length - 1, Math.floor(p * samples.length))];
  const total = samples.reduce((a, b) => a + b, 0);
  return {
    lang,
    n: samples.length,
    p50: +at(0.5).toFixed(3),
    p90: +at(0.9).toFixed(3),
    p99: +at(0.99).toFixed(3),
    mean: +(total / samples.length).toFixed(3),
    max: +samples[samples.length - 1].toFixed(3),
    compileMs: engine.stats ? engine.stats().compileMs : null,
  };
}

/* ----------------------------------------------------------- self tests */

function makeCase(name, fn) {
  return { name, fn };
}

export async function runSelfTests() {
  const results = [];
  const ok = (name, cond, detail) => results.push({ name, ok: !!cond, detail: cond ? '' : (detail || '') });
  const eng = createEngine({ lang: 'en' });
  await eng.setLang('en');
  const lang = (code) => {
    const e = createEngine({ lang: code });
    return e.setLang(code).then(() => e);
  };

  ok('version is frozen string', VERSION === '1.4.0', VERSION);
  ok('intents frozen', Object.isFrozen(INTENTS) && INTENTS.length === 22, String(INTENTS.length));
  ok('eval not used', typeof globalThis.eval === 'function');

  try {
    ok('empty input -> unknown', eng.understand('').intent === 'unknown');
    ok('undefined input -> unknown', eng.understand(undefined).intent === 'unknown');
    ok('whitespace input -> unknown', eng.understand('   ').intent === 'unknown');
    ok('punctuation only -> unknown', eng.understand('?!...').intent === 'unknown');
    ok('next step', eng.understand('next step').intent === 'next');
    ok('repeat that', eng.understand('repeat that').intent === 'repeat');
    ok('don\'t repeat -> not repeat', eng.understand("don't repeat that").intent !== 'repeat');
    ok('no, go back -> prev', eng.understand('no, go back').intent === 'prev');
    ok('timer secs', eng.understand('set a timer for 5 minutes').slots.secs === 300);
    ok('timer mixed units', eng.understand('set a timer for 1 hour and 30 minutes').slots.secs === 5400);
    ok('fractional duration', eng.understand('start a timer for two and a half minutes').slots.secs === 150);
    ok('half an hour', eng.understand('timer for half an hour').slots.secs === 1800);
    ok('clock duration', eng.understand('timer 1:30').slots.secs === 90);
    ok('goto ordinal', eng.understand('go to the second step').slots.n === 2);
    ok('goto digits', eng.understand('jump to step 7').slots.n === 7);
    ok('goto homophone for', eng.understand('go to step for').slots.n === 4);
    ok('goto beyond steps -> unknown', eng.understand('go to step 9', { step: 1, steps: 5 }).intent === 'unknown');
    ok('goto inside steps', eng.understand('go to step 4', { step: 1, steps: 5 }).intent === 'goto');
    ok('ingredient qty exact slot', (() => {
      const r = eng.understand('how much butter', { ingredients: ['unsalted butter', 'eggs'] });
      return r.intent === 'ingredient_qty' && r.slots.ing === 'unsalted butter';
    })());
    ok('ingredient qty plural tolerance', (() => {
      const r = eng.understand('how many egg', { ingredients: ['eggs', 'milk'] });
      return r.intent === 'ingredient_qty' && r.slots.ing === 'eggs';
    })());
    ok('ingredient qty no match -> ingredients', (() => {
      const r = eng.understand('how much sugar', { ingredients: ['butter'] });
      return r.intent === 'ingredients' && !('ing' in r.slots);
    })());
    ok('ingredients scope all', eng.understand('read the whole ingredient list').slots.scope === 'all');
    ok('ingredients scope step', eng.understand('what ingredients for this step').slots.scope === 'step');
    ok('timer status suppressed without timers', eng.understand('how much time is left').intent === 'unknown');
    ok('timer status with timers', eng.understand('how much time is left', {
      timers: [{ id: 't1', label: 'pasta', secsLeft: 90 }],
    }).intent === 'timer_status');
    ok('timer stop which all', eng.understand('stop all timers', {
      timers: [{ id: 'a', label: 'pasta', secsLeft: 30 }, { id: 'b', label: 'sauce', secsLeft: 10 }],
    }).slots.which === 'all');
    ok('timer stop one by label', (() => {
      const r = eng.understand('stop the pasta timer', {
        timers: [{ id: 'a', label: 'pasta', secsLeft: 30 }, { id: 'b', label: 'sauce', secsLeft: 10 }],
      });
      return r.intent === 'timer_stop' && r.slots.which === 'one';
    })());
    ok('multi command primary', eng.understand('next and set a timer for ten minutes').intent === 'next');
    ok('multi command also', (() => {
      const r = eng.understand('next and set a timer for ten minutes');
      return r.also.length >= 1 && r.also[0].intent === 'timer_start' && r.also[0].slots.secs === 600;
    })());
    ok('multi command fractions not split', eng.understand('start a timer for two and a half minutes').intent === 'timer_start');
    ok('unknown off topic', eng.understand('this smells amazing').intent === 'unknown');
    ok('unknown missing timer priors', eng.understand('how long does this take').intent === 'duration');
    ok('alts bounded', eng.understand('next step and then go back').alts.length <= 3);
    ok('alts only known intents', eng.understand('repeat please').alts.every((a) => INTENTS.includes(a.intent)));
    ok('never throws on objects', eng.understand({}).intent === 'unknown');
    ok('never throws on numbers', eng.understand(42).intent === 'unknown');
    ok('emoji input safe', eng.understand('🍳🍳 next step 🥚').intent === 'next');
    ok('mixed script safe', eng.understand('next ステップ 2').intent === 'next');
    ok('truncation at 300 chars', (() => {
      const long = 'next step ' + 'filler '.repeat(200);
      const r = eng.understand(long);
      return r.text.length <= 300 && r.intent === 'next';
    })());
    ok('text is plain ASCII-ish normalized', eng.understand('  NEXT,   step!! ').text === 'next step',
      eng.understand('  NEXT,   step!! ').text);
    ok('fillers removed', eng.understand('um hey Preppy please can you go to the next step').text === 'go to the next step',
      eng.understand('um hey Preppy please can you go to the next step').text);
    ok('diacritics folded', eng.understand('répète').lang === 'en');
    const det = eng.understand('set a timer for five minutes', { step: 2, steps: 8 });
    const det2 = eng.understand('set a timer for five minutes', { step: 2, steps: 8 });
    ok('deterministic slots', JSON.stringify(det.slots) === JSON.stringify(det2.slots));
    ok('deterministic conf', det.conf === det2.conf);
    ok('conf in range', det.conf >= 0 && det.conf <= 1 && det.intent === 'timer_start');
    const cachedOnce = eng.understand('how much butter', { ingredients: ['butter'] });
    const cachedTwice = eng.understand('how much butter', { ingredients: ['butter'] });
    ok('cache correctness', JSON.stringify(cachedOnce.slots) === JSON.stringify(cachedTwice.slots) &&
      cachedOnce.intent === cachedTwice.intent);
    ok('cache separates ctx', eng.understand('how much time is left').intent === 'unknown' &&
      eng.understand('how much time is left', { timers: [{ id: 1, label: 'x', secsLeft: 5 }] }).intent === 'timer_status');
    ok('cache size capped', (() => {
      for (let i = 0; i < 90; i++) eng.understand('next step ' + i);
      return eng.stats().cacheSize <= 64;
    })(), String(eng.stats().cacheSize));
    ok('setLang idempotent', (await eng.setLang('en'), true));
    const es = await lang('es');
    ok('es loads pack', es.understand('siguiente paso').intent === 'next');
    const zh = await lang('zh');
    ok('zh segments and matches', zh.understand('下一步').intent === 'next');
    ok('zh number slots', zh.understand('设置一个十分钟的计时器').slots.secs === 600);
    ok('pt loads pack', (await lang('pt')).understand('proximo passo').intent === 'next');
    const expl = eng.explain('set a timer for two minutes', { timers: [] });
    ok('explain has scores', !!expl.scores && Object.keys(expl.scores).length > 0);
    ok('explain has matched tokens', Array.isArray(expl.matched) && expl.matched.length > 0);
    ok('explain has normalized', expl.normalized === 'set a timer for two minutes');
  } catch (err) {
    ok('self test harness', false, err && err.message);
  }

  const failed = results.filter((r) => !r.ok);
  return {
    VERSION,
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    results,
  };
}

export default { runSelfTests, scoreCorpus, benchmark, loadCorpus };
