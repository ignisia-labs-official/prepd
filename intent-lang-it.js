// intent-lang-it.js - Italian language pack for intent-engine.
// Data only. The engine compiles this into Maps/Sets once, at pack load.

export const pack = {
  code: 'it',
  name: 'Italian',
  seg: 'space',
  fold: true,

  // hesitation and politeness, removed before matching (multi-word entries too)
  fillers: [
    'ehm', 'eh', 'mm', 'mhm', 'um', 'uh', 'ah', 'oh', 'boh', 'cioè', 'cioe', 'insomma',
    'allora', 'praticamente',
    'tipo', 'dai', 'vabbè', 'vabbe', 'ok', 'okay', 'per favore', 'per piacere',
    'per cortesia', 'puoi', 'potresti', 'puoi per favore', 'mi puoi', 'mi potresti',
    'vorrei', 'per me', 'ehi', 'hey', 'prego', 'quindi', 'guarda', 'senti',
    'un attimo di pazienza', 'preppy', 'prepi',
  ],

  wake: [
    'preppy', 'prepi', 'preppie', 'preppì', 'preppi', 'peppy', 'prep i', 'prep e',
    'prepì', 'prappy', 'prep', 'preppy bot',
  ],
  wakeStart: ['pronto', 'pretta'],

  negators: ['non', 'mai'],

  connectors: ['e'],
  articles: ['il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'dei', 'delle'],
  conjunctions: ['e', 'anche', 'poi'],

  allWords: ['tutti', 'tutte', 'tutto', 'tutta', 'intero', 'intera', 'completo', 'completa', 'entrambi'],

  weights: {
    next: 3.0, prev: 3.0, first: 3.0, last: 3.0, goto: 3.0, repeat: 3.0, clarify: 3.2,
    ingredients: 3.0, ingredient_qty: 3.0, timer_start: 3.0, timer_stop: 3.0,
    timer_status: 3.2, temperature: 3.2, duration: 3.2, wait: 3.0, sleep: 3.0,
    quit: 3.0, thanks: 2.8, greet: 2.8, affirm: 2.8, deny: 2.8,
  },
  keywordWeights: {
    next: 1.5, prev: 1.5, repeat: 1.5, clarify: 1.5, ingredients: 1.7, ingredient_qty: 1.6,
    timer_start: 1.4, timer_stop: 1.5, timer_status: 1.5, temperature: 2.0, duration: 1.5,
    wait: 1.6, sleep: 1.6, quit: 1.6, thanks: 1.6, greet: 1.6, affirm: 1.6, deny: 1.6,
  },

  stepWords: ['passo', 'passi', 'punto', 'istruzione', 'istruzioni', 'fase', 'tappa'],
  stepHomophones: ['pazo'],
  gotoHomophones: { per: 4, tra: 3, fra: 3 },

  numbers: {
    zero: 0, uno: 1, una: 1, un: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6,
    sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13,
    quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18,
    diciannove: 19,
    venti: 20, ventuno: 21, ventidue: 22, ventitré: 23, ventitre: 23, ventiquattro: 24,
    venticinque: 25, ventisei: 26, ventisette: 27, ventotto: 28, ventinove: 29,
    trenta: 30, trentuno: 31, trentadue: 32, trentatré: 33, trentatre: 33,
    trentaquattro: 34, trentacinque: 35, trentasei: 36, trentasette: 37, trentotto: 38,
    trentanove: 39,
    quaranta: 40, quarantuno: 41, quarantadue: 42, quarantatré: 43, quarantatre: 43,
    quarantaquattro: 44, quarantacinque: 45, quarantasei: 46, quarantasette: 47,
    quarantotto: 48, quarantanove: 49,
    cinquanta: 50, cinquantuno: 51, cinquantadue: 52, cinquantatré: 53, cinquantatre: 53,
    cinquantaquattro: 54, cinquantacinque: 55, cinquantasei: 56, cinquantasette: 57,
    cinquantotto: 58, cinquantanove: 59,
    sessanta: 60, sessantuno: 61, sessantadue: 62, sessantatré: 63, sessantatre: 63,
    sessantaquattro: 64, sessantacinque: 65, sessantasei: 66, sessantasette: 67,
    sessantotto: 68, sessantanove: 69,
    settanta: 70, settantuno: 71, settantadue: 72, settantatré: 73, settantatre: 73,
    settantaquattro: 74, settantacinque: 75, settantasei: 76, settantasette: 77,
    settantotto: 78, settantanove: 79,
    ottanta: 80, ottantuno: 81, ottantadue: 82, ottantatré: 83, ottantatre: 83,
    ottantaquattro: 84, ottantacinque: 85, ottantasei: 86, ottantasette: 87,
    ottantotto: 88, ottantanove: 89,
    novanta: 90, novantuno: 91, novantadue: 92, novantatré: 93, novantatre: 93,
    novantaquattro: 94, novantacinque: 95, novantasei: 96, novantasette: 97,
    novantotto: 98, novantanove: 99,
  },

  ordinals: {
    primo: 1, prima: 1, secondo: 2, seconda: 2, terzo: 3, terza: 3, quarto: 4,
    quinto: 5, sesto: 6, settimo: 7, ottavo: 8, decimo: 10,
    undicesimo: 11, dodicesimo: 12,
  },

  units: {
    hour: ['ora', 'ore', 'oretta', 'orette'],
    min: ['minuto', 'minuti', 'min'],
    sec: ['secondo', 'secondi', 'sec'],
  },

  fractions: {
    mezzo: 0.5, mezza: 0.5, metà: 0.5, meta: 0.5, quarto: 0.25, quarta: 0.25,
  },

  homophones: {
    paso: 'passo', passso: 'passo',
    prosimo: 'prossimo', prosima: 'prossima',
    avnti: 'avanti', avante: 'avanti', avannti: 'avanti',
    indietr: 'indietro',
    ripetti: 'ripeti', ripete: 'ripeti', ripetere: 'ripeti',
    timmer: 'timer', tajmer: 'timer', taimer: 'timer',
    minutti: 'minuti', minut: 'minuti', minuta: 'minuti', minuiti: 'minuti',
    minutis: 'minuti', timers: 'timer', smettis: 'smetti', spegnis: 'spegni',
    cinques: 'cinque', passos: 'passo', silenzios: 'silenzio', quantos: 'quanto',
    fermas: 'ferma', itimer: 'timer', ottos: 'otto', zucchiero: 'zucchero',
    ingredientis: 'ingredienti', toglis: 'togli', questos: 'questo',
    seccondi: 'secondi', secondii: 'secondi',
    deici: 'dieci', diece: 'dieci', undicci: 'undici', dodicci: 'dodici',
    quindoci: 'quindici', diciotto: 'diciotto', dicianove: 'diciannove',
    quatrro: 'quattro', quatro: 'quattro',
    ventii: 'venti', trentaa: 'trenta', quarantaa: 'quaranta',
    mezo: 'mezzo',
    qunato: 'quanto', quantoo: 'quanto', quanta: 'quanta',
    tempertura: 'temperatura', temperaura: 'temperatura',
    spegne: 'spegni', annula: 'annulla', anulla: 'annulla', alarma: 'allarme',
    grazzie: 'grazie', grazia: 'grazie', buongiorrno: 'buongiorno',
    arivederci: 'arrivederci',
    ingradienti: 'ingredienti', ingredenti: 'ingredienti',
    mezzora: 'mezza', fermalo: 'ferma',
    zmetti: 'smetti', smeti: 'smetti', esci: 'esci',
  },

  phrases: {
    next: [
      'avanti', 'passo successivo', 'prossimo passo', 'vai avanti', 'continua',
      'prosegui', 'andiamo avanti', 'passa al prossimo passo', 'vai al passo successivo',
      'la prossima istruzione', 'continua per favore', 'avanti così',
      'passiamo al passo dopo', 'vai alla prossima', 'prossimo', 'dopo questo',
      'vai al prossimo', 'procedi', 'continua il passo',
    ],
    prev: [
      'indietro', 'torna indietro', 'passo precedente', 'vai indietro',
      'torna al passo prima', 'indietro di un passo', 'passo prima',
      'torna al precedente', 'rifai il passo prima', 'vai un passo indietro',
      'torna su', 'indietro un passo', 'torna al passo precedente', 'precedente',
    ],
    first: [
      'primo passo', 'vai al primo passo', 'ricomincia', 'ricomincia da capo',
      'riparti da capo', "riparti dall'inizio", "torna all'inizio", 'inizio',
      'reset', 'prima istruzione', "vai all'inizio", 'ricomincia tutto',
      "dall'inizio", 'torna al primo passo',
    ],
    last: [
      'ultimo passo', 'vai all ultimo passo', 'alla fine', 'vai alla fine',
      'salta alla fine', 'ultima istruzione', 'passo finale',
      'il passo finale', 'vai al passo finale',
    ],
    goto: [
      'vai al passo', 'vai al passo numero', 'salta al passo', 'passa al passo',
      'portami al passo', 'torna al passo', 'al passo', ['passo', 1.6],
      'vai a', 'salta a', 'vai al numero', 'spostati al passo',
      ['secondo passo', 2.9], ['terzo passo', 2.9], ['quarto passo', 2.9],
      ['quinto passo', 2.9], ['sesto passo', 2.9], ['settimo passo', 2.9],
      ['ottavo passo', 2.9], ['decimo passo', 2.9],
    ],
    repeat: [
      'ripeti', 'ripeti per favore', 'ripeti quello', 'di nuovo', 'ancora',
      'un altra volta', 'come hai detto', 'puoi ripetere', 'ripetilo',
      'ripeti il passo', 'di nuovo per favore', 'ripeti ancora',
      'non ti ho sentito', 'mi sono perso', 'ridimmi', 'scusa',
    ],
    clarify: [
      'spiega', 'spiegami', 'cosa vuoi dire', 'cosa significa', 'come faccio',
      'non capisco', 'non ho capito', 'in parole semplici', 'più semplice',
      'spiegami meglio', 'fammi capire', 'in che senso',
      'spiega il passo', 'non ho capito bene', 'non lo so fare', 'aiutami a capire',
      'capire meglio', 'voglio capire meglio',
    ],
    ingredients: [
      'cosa mi serve', 'quali ingredienti', 'ingredienti', 'la lista degli ingredienti',
      'leggi gli ingredienti', 'cos altro mi serve', 'cosa ci va',
      'mostrami gli ingredienti', 'elenca gli ingredienti', 'lista ingredienti',
      'leggi la lista', 'gli ingredienti di questo passo', 'gli ingredienti per questo passo',
      'dimmi tutti gli ingredienti', 'leggi tutta la lista', 'la lista completa',
      'cosa serve per questo passo', 'tutti gli ingredienti', 'tutti gli ingredienti della ricetta',
    ],
    ingredient_qty: [
      'quanto', 'quanti', 'quanta', 'quante', 'quanto di', 'quanto ne serve',
      'che quantità', 'quanto devo usarne', 'quanto devo usare',
      'quanti ne servono', 'quanta ne serve', 'quanto ce ne vuole',
    ],
    timer_start: [
      'avvia il timer', 'avvia un timer', 'imposta un timer', 'imposta il timer',
      'metti un timer', 'timer per', 'imposta un timer per', 'avvia un timer per',
      'imposta un timer da', 'un timer da', 'parti con il timer', 'sveglia tra',
      'nuovo timer', 'fammi un timer da', 'conta alla rovescia', ['timer', 2.2],
      'metti il timer', 'timer da',
    ],
    timer_stop: [
      'ferma il timer', 'ferma i timer', 'annulla il timer', 'cancella il timer',
      'spegni il timer', 'interrompi il timer', 'ferma tutto', 'annulla tutti i timer',
      'ferma l allarme', 'togli il timer', 'fermalo', ['ferma', 1.7],
      'spegni l allarme', 'chiudi il timer', 'cancella tutti i timer', 'cancella i timer',
      'spegni tutti i timer',
    ],
    timer_status: [
      'quanto manca', 'quanto tempo manca', 'quanto tempo resta', 'tempo rimasto',
      'quanto resta', 'manca molto',       'quanto tempo è rimasto', 'quanto manca al timer',
      'controlla il timer', 'quanto tempo c è ancora',
      'ispeziona il timer',
    ],
    temperature: [
      'a che temperatura', 'che temperatura', 'quanto caldo', 'temperatura del forno',
      'a che gradi', 'quanti gradi', 'che impostazione', 'temperatura',
      'a che temperatura va il forno', 'che temperatura devo mettere',
      'quanto deve essere caldo il forno', 'che calore', 'impostazione del forno',
    ],
    duration: [
      'quanto tempo ci vuole', 'quanto ci vuole', 'quanto dura', 'tempo di cottura',
      'quanto tempo serve', 'quanto tempo devo cuocere', 'per quanto tempo',
      'quanto tempo in forno', 'durata', 'quanto tempo ci mette',
      'quanto tempo resta in forno', 'quanto tempo ci vuole per questo passo',
    ],
    wait: [
      'aspetta', 'un attimo', 'un momento', 'aspetta un attimo', 'non ancora',
      'non andare avanti', 'fermati un secondo', 'dammi un secondo', 'dammi un attimo',
      'vai piano', 'aspetta un secondo', ['piano', 2.0], 'non adesso',
      'tieni il segno', 'aspetta ancora',
    ],
    sleep: [
      'stai zitto', 'zitto', 'silenzio', 'mettiti in pausa', 'smetti di ascoltare',
      'spegni il microfono', 'microfono spento', 'vai a dormire',
      'modalità silenziosa', 'muto', 'non ascoltare più', 'fai silenzio',
    ],
    quit: [
      'smetti di cucinare', 'esci', 'chiudi la ricetta', 'ho finito di cucinare',
      'ho finito', 'basta così', 'fine ricetta', 'spegni tutto',
      'termina la ricetta', 'esci dalla ricetta', 'chiudi tutto', 'arrivederci',
      'buonanotte', 'sono finito', 'interrompi la ricetta',
    ],
    thanks: [
      'grazie', 'grazie mille', 'molte grazie', 'ti ringrazio', 'grazie tante',
      'ottimo grazie', 'perfetto grazie', 'grazie davvero', 'grazie infinite',
    ],
    greet: [
      'ciao', 'salve', 'buongiorno', 'buonasera', 'buon pomeriggio', 'ciao preppy',
      'salve a tutti', 'ehi ciao', 'buondì',
    ],
    affirm: [
      'sì', 'certo', 'esatto', 'giusto', 'va bene', 'perfetto', 'ottimo',
      "d'accordo", 'assolutamente', 'confermo', 'vero', 'certo che sì',
      'proprio così',
    ],
    deny: [
      'no', 'non va bene', 'sbagliato', 'niente affatto', 'assolutamente no',
      'no grazie', 'non è giusto', 'basta', 'negativo', 'non corretto',
      'nemmeno per idea',
    ],
  },

  keywords: {
    next: [['prossimo', 1.5], ['avanti', 1.5], ['continua', 1.4], ['successivo', 1.4]],
    prev: [['indietro', 1.5], ['precedente', 1.5], ['prima', 1.0]],
    repeat: [['ripeti', 1.5], ['ancora', 1.3], ['ridimmi', 1.4]],
    clarify: [['spiega', 1.5], ['capisco', 1.2], ['significa', 1.2]],
    ingredients: [['ingredienti', 1.7], ['ingrediente', 1.4], ['lista', 1.2]],
    ingredient_qty: [['quanto', 1.5], ['quanti', 1.5], ['quantità', 1.6]],
    timer_start: [['timer', 1.4], ['cronometro', 1.4]],
    timer_stop: [['annulla', 1.5], ['ferma', 1.4], ['cancella', 1.4]],
    timer_status: [['manca', 1.4], ['resta', 1.2], ['rimasto', 1.3]],
    temperature: [['temperatura', 2.0], ['forno', 1.0], ['gradi', 1.4]],
    duration: [['durata', 1.4], ['cottura', 1.3]],
    wait: [['aspetta', 1.6], ['momento', 1.2], ['attimo', 1.2]],
    sleep: [['silenzio', 1.6], ['zitto', 1.5], ['microfono', 1.4]],
    quit: [['esci', 1.6], ['finita', 1.3], ['basta', 1.2]],
    thanks: [['grazie', 1.6], ['ringrazio', 1.5]],
    greet: [['ciao', 1.6], ['salve', 1.4], ['buongiorno', 1.5]],
    affirm: [['sì', 1.6], ['esatto', 1.4], ['certo', 1.4]],
    deny: [['no', 1.6], ['sbagliato', 1.4]],
  },

  wordExtras: [
    'cosa', 'che', 'quale', 'quali', 'come', 'quando', 'dove', 'chi', 'perché', 'perche',
    'di', 'del', 'della', 'dei', 'delle', 'a', 'al', 'alla', 'in', 'con', 'su', 'per',
    'mi', 'ti', 'si', 'ci', 'ne', 'lo', 'la', 'li', 'le', 'un', 'una', 'uno',
    'serve', 'servono', 'devo', 'devi', 'posso', 'puoi', 'voglio', 'vorrei',
    'leggi', 'dimmi', 'mostra', 'metti', 'imposta', 'avvia', 'vai', 'torna',
    'grado', 'gradi', 'caldo', 'freddo', 'minuto', 'minuti', 'ora', 'ore',
    'burro', 'zucchero', 'uova', 'uovo', 'latte', 'farina', 'aglio', 'sale',
    'cipolla', 'cipolle', 'pasta', 'sugo', 'riso', 'olio', 'formaggio',
  ],

  protectedWords: ['no', 'non', 'mai', 'stop', 'passo', 'primo', 'ultimo', 'due', 'tre'],
};

export default pack;
