// intent-lang-de.js - German (de) language pack for intent-engine.
// Data only. The engine compiles this into Maps at pack load.
// German numbers are written as one word (einundzwanzig), so 21-99 are listed.

export const pack = {
  code: 'de',
  name: 'German',
  seg: 'space',
  fold: true,

  fillers: [
    'äh', 'ähm', 'eh', 'hm', 'hmm', 'also', 'na', 'naja',
    'bitte', 'doch', 'ja mal', 'sag mal', 'hör mal', 'hör zu',
    'like', 'well', 'um', 'uh', 'hey', 'ok', 'okay',
    'kannst du', 'könnten sie', 'kannst du bitte', 'würdest du', 'können sie',
    'ich möchte', 'ich will', 'ich hätte gern', 'gib mir', 'zeig mir',
    'ok', 'okay', 'so', 'jetzt', 'eben', 'einfach', 'preppy',
  ],

  wake: [
    'preppy', 'prepi', 'preppi', 'preppie', 'prepy', 'prep i', 'prep e',
    'peppy', 'prep', 'präppi', 'bräppi',
  ],
  wakeStart: ['prep', 'prêt'],

  negators: ['nicht', 'kein', 'keine', 'keinen', 'keinem', 'nie', 'niemals'],

  connectors: ['und'],
  articles: ['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer'],
  conjunctions: ['und', 'dann', 'auch', 'danach'],

  allWords: ['alle', 'alles', 'ganze', 'ganzen', 'komplette', 'kompletten', 'vollständige'],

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

  stepWords: ['schritt', 'schritte', 'schritten', 'schritt nummer', 'teil', 'teilschritt'],
  stepHomophones: ['schrit', 'schriit'],
  gotoHomophones: {},

  numbers: {
    null: 0, eins: 1, ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5,
    sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12,
    dreizehn: 13, vierzehn: 14, fünfzehn: 15, funfzehn: 15, sechzehn: 16, siebzehn: 17,
    achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40,
    fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90,
    eineinhalb: 1.5, anderthalb: 1.5, zweieinhalb: 2.5, dreieinhalb: 3.5,
    "einundzwanzig": 21, "zweiundzwanzig": 22, "dreiundzwanzig": 23, "vierundzwanzig": 24,
    "fünfundzwanzig": 25, "sechsundzwanzig": 26, "siebenundzwanzig": 27, "achtundzwanzig": 28,
    "neunundzwanzig": 29, "einunddreißig": 31, "zweiunddreißig": 32, "dreiunddreißig": 33,
    "vierunddreißig": 34, "fünfunddreißig": 35, "sechsunddreißig": 36, "siebenunddreißig": 37,
    "achtunddreißig": 38, "neununddreißig": 39, "einundvierzig": 41, "zweiundvierzig": 42,
    "dreiundvierzig": 43, "vierundvierzig": 44, "fünfundvierzig": 45, "sechsundvierzig": 46,
    "siebenundvierzig": 47, "achtundvierzig": 48, "neunundvierzig": 49, "einundfünfzig": 51,
    "zweiundfünfzig": 52, "dreiundfünfzig": 53, "vierundfünfzig": 54, "fünfundfünfzig": 55,
    "sechsundfünfzig": 56, "siebenundfünfzig": 57, "achtundfünfzig": 58, "neunundfünfzig": 59,
    "einundsechzig": 61, "zweiundsechzig": 62, "dreiundsechzig": 63, "vierundsechzig": 64,
    "fünfundsechzig": 65, "sechsundsechzig": 66, "siebenundsechzig": 67, "achtundsechzig": 68,
    "neunundsechzig": 69, "einundsiebzig": 71, "zweiundsiebzig": 72, "dreiundsiebzig": 73,
    "vierundsiebzig": 74, "fünfundsiebzig": 75, "sechsundsiebzig": 76, "siebenundsiebzig": 77,
    "achtundsiebzig": 78, "neunundsiebzig": 79, "einundachtzig": 81, "zweiundachtzig": 82,
    "dreiundachtzig": 83, "vierundachtzig": 84, "fünfundachtzig": 85, "sechsundachtzig": 86,
    "siebenundachtzig": 87, "achtundachtzig": 88, "neunundachtzig": 89, "einundneunzig": 91,
    "zweiundneunzig": 92, "dreiundneunzig": 93, "vierundneunzig": 94, "fünfundneunzig": 95,
    "sechsundneunzig": 96, "siebenundneunzig": 97, "achtundneunzig": 98, "neunundneunzig": 99,
  },

  ordinals: {
    erste: 1, erster: 1, erstes: 1, ersten: 1, erstem: 1,
    zweite: 2, zweiter: 2, zweiten: 2, zweitem: 2,
    dritte: 3, dritter: 3, dritten: 3, drittem: 3,
    vierte: 4, vierter: 4, vierten: 4, fünfte: 5, fünfter: 5, fünften: 5,
    sechste: 6, sechsten: 6, siebte: 7, siebten: 7, achte: 8, achten: 8,
    neunte: 9, neunten: 9, zehnte: 10, zehnten: 10, elfte: 11, zwölfte: 12,
  },

  units: {
    hour: ['stunde', 'stunden', 'std'],
    min: ['minute', 'minuten', 'min'],
    sec: ['sekunde', 'sekunden', 'sek'],
  },

  fractions: {
    halb: 0.5, halbe: 0.5, halben: 0.5, halber: 0.5, halbes: 0.5, viertel: 0.25,
  },

  homophones: {
    schrit: 'schritt', schriit: 'schritt', schrittes: 'schritt',
    naechste: 'nächste', naechsten: 'nächsten', naechster: 'nächster',
    zurueck: 'zurück', zuruck: 'zurück', zurük: 'zurück', zurrück: 'zurück',
    timmer: 'timer', tiner: 'timer',
    minnute: 'minute', minten: 'minuten',
    temperetatur: 'temperatur', temparatur: 'temperatur', temperattur: 'temperatur',
    zutate: 'zutaten', zuttaten: 'zutaten',
    wiederhohlen: 'wiederholen', wiederhohle: 'wiederhole', wiederhohl: 'wiederhol',
    weider: 'weiter', weite: 'weiter', weitter: 'weiter',
    erklaer: 'erklär', erklaere: 'erkläre', erklaerung: 'erklärung',
    hoer: 'hör', hoeren: 'hören', tschuess: 'tschüss', gruess: 'grüß',
    fuenf: 'fünf', funf: 'fünf', zwoelf: 'zwölf',
    dreissig: 'dreißig', gefaellt: 'gefällt', waere: 'wäre',
    heiss: 'heiß', nict: 'nicht', driten: 'dritten', vorigers: 'voriger',
    beendes: 'beende', wiederholes: 'wiederhole', temperaturs: 'temperatur',
    zutatenlistes: 'zutatenliste', ma: 'mal', seit: 'sei',
    uebrig: 'übrig', brichs: 'brich', langes: 'lange', vornes: 'vorne',
    vorbereitens: 'vorbereiten', einmals: 'einmal', gutens: 'guten',
    zutatens: 'zutaten', rezepts: 'rezept',
  },

  phrases: {
    next: [
      'weiter', 'nächster schritt', 'zum nächsten schritt', 'nächsten schritt',
      'weiter gehts', 'mach weiter', 'fortfahren', 'weiter machen', 'geh weiter',
      'nächste', 'vorwärts', 'weiter zum nächsten schritt', 'zum nächsten',
      'geh zum nächsten schritt', 'nächstes', 'weiter so', 'bitte weiter',
      'mach weiter bitte',
    ],
    prev: [
      'zurück', 'einen schritt zurück', 'zurück gehen', 'geh zurück',
      'vorheriger schritt', 'zum vorherigen schritt', 'vorher', 'voriger schritt',
      'zurück zum vorherigen schritt', 'nochmal zurück', 'rückwärts',
      'einen schritt nach hinten', 'geh einen schritt zurück', 'zurück zum schritt davor',
    ],
    first: [
      'erster schritt', 'zum ersten schritt', 'von vorne', 'von anfang', 'von anfang an',
      'nochmal von vorne', 'neu starten', 'starte neu', 'anfang', 'zum anfang',
      'ganz von vorne', 'setz neu auf', 'starte von vorne', 'zurück zum anfang',
    ],
    last: [
      'letzter schritt', 'zum letzten schritt', 'ans ende', 'zum ende',
      'ende des rezepts', 'das ende', 'springe zum ende', 'letzte', 'der letzte schritt',
      'zum schluss', 'geh zum letzten schritt',
    ],
    goto: [
      'geh zu schritt', 'gehe zu schritt', 'springe zu schritt', 'wechsle zu schritt',
      'schritt', 'zu schritt', 'geh zu nummer', 'zum schritt nummer',
      'bring mich zu schritt', 'gehe zu schritt nummer', 'geh zum schritt',
      ['schritt', 1.6], ['bring mich zu', 2.2],
    ],
    repeat: [
      'wiederholen', 'wiederhole', 'wiederhole das', 'nochmal', 'sag das nochmal',
      'wie bitte', 'was hast du gesagt', 'noch einmal', 'bitte wiederholen',
      'sag es nochmal', 'ich hab das nicht verstanden', 'wie war das',
      'wiederhol das bitte', 'kannst du das wiederholen', 'sag das bitte nochmal',
      ['wie', 2.2], 'wiederhol das', 'wiederholen sie das',
    ],
    clarify: [
      'erklären', 'erklär das', 'erklär mir das', 'was meinst du', 'wie mach ich das',
      'wie geht das', 'ich verstehe nicht', 'ich verstehe das nicht',
      'ich versteh das nicht', 'zerlegen',
      'einfacher', 'in einfachen worten', 'was bedeutet das', 'erklär den schritt',
      'ich habe das nicht verstanden', 'erklär das mal', 'was soll ich machen',
    ],
    ingredients: [
      'was brauche ich', 'welche zutaten', 'zutaten', 'zutatenliste', 'lies die zutaten',
      'was kommt rein', 'welche zutaten brauche ich', 'alle zutaten',
      'die ganze zutatenliste', 'liste der zutaten', 'was muss ich vorbereiten',
      'was gehört dazu', 'was brauche ich dafür', 'welche zutaten brauche ich dafür',
      'welche zutaten für diesen schritt', 'was brauche ich für diesen schritt',
    ],
    ingredient_qty: [
      'wie viel', 'wieviel', 'wie viele', 'welche menge', 'wie viel davon',
      'wie viel brauche ich', 'wie viele brauche ich', 'welche menge von',
      'wie viel gramm', 'wie viel nehme ich', 'wie viel muss ich nehmen',
    ],
    timer_start: [
      'stelle einen timer', 'stell einen timer', 'stelle den timer', 'timer stellen',
      'starte den timer', 'starte einen timer', 'timer für', 'timer auf', 'neuer timer',
      'alarm für', 'countdown', 'wecker für', 'stelle einen timer für',
      ['timer', 2.2], 'stellen sie einen timer', 'starten sie den timer',
      'stelle einen wecker', 'timer auf fünf minuten', 'stell den timer',
    ],
    timer_stop: [
      'stoppe den timer', 'stopp den timer', 'timer stoppen', 'brich den timer ab',
      'schalte den timer aus', 'lösche den timer', 'beende den timer',
      'alle timer stoppen', 'stoppe alle timer', 'timer aus', 'timer abbrechen',
      'schalte den wecker aus', 'beende alle timer', ['stopp', 1.7], ['halt', 1.7],
    ],
    timer_status: [
      'wieviel zeit ist übrig', 'wieviel zeit bleibt',
      'wie lange läuft der timer noch', 'wie lange noch', 'restzeit',
      'wieviel zeit noch', 'wieviel zeit ist noch übrig', 'was zeigt der timer',
      'läuft der timer noch', 'wieviel zeit habe ich noch',
      'wieviel zeit ist auf dem timer',
    ],
    temperature: [
      'welche temperatur', 'bei welcher temperatur', 'wie heiß', 'ofentemperatur',
      'wie warm', 'auf welche temperatur', 'welche hitze', 'temperatur',
      'welche temperatur hat der ofen', 'wieviel grad',
      'wie heiß muss der ofen sein', 'auf wieviel grad',
    ],
    duration: [
      'wie lange dauert das', 'wie lange dauert es', 'wie lange muss ich', 'garzeit',
      'kochzeit', 'gesamtdauer', 'wie lange braucht das', 'wie lange dauert der schritt',
      'wie lange im ofen', 'wie lange insgesamt', 'wie lange muss das kochen',
      'wie lange dauert dieser schritt',
    ],
    wait: [
      'warte', 'warte kurz', 'einen moment', 'eine sekunde', 'kurz warten',
      'noch nicht', 'mach noch nicht weiter', 'nicht weiter', 'halt kurz an',
      'langsam', 'warten sie kurz', 'moment mal', 'warte mal', 'noch nicht weiter',
    ],
    sleep: [
      'hör auf zuzuhören', 'hör auf zuhören', 'schlaf', 'schlafe', 'stumm', 'sei still', 'ruhe',
      'schweigen', 'mikro aus', 'schlafmodus', 'sei leise', 'hör auf zuzuhören',
      'stoppe das zuhören', 'mikrofon aus',
    ],
    quit: [
      'hör auf zu kochen', 'kochen beenden', 'beende die küche', 'ich bin fertig',
      'ich habe fertig', 'fertig gekocht', 'rezept beenden', 'beende das rezept',
      'ausschalten', 'tschüss', 'auf wiedersehen', 'kochen abbrechen',
      'ich bin fertig mit kochen', 'beende das kochen',
    ],
    thanks: [
      'danke', 'vielen dank', 'danke schön', 'danke sehr', 'besten dank',
      'ich danke dir', 'ich danke ihnen', 'danke dir', 'vielen lieben dank',
      'danke vielmals',
    ],
    greet: [
      'hallo', 'hi', 'guten morgen', 'guten tag', 'guten abend', 'servus', 'moin',
      'grüß dich', 'hallo preppy', 'hallo zusammen', 'guten morgen preppy',
    ],
    affirm: [
      'ja', 'jep', 'genau', 'richtig', 'stimmt', 'sicher', 'natürlich', 'absolut',
      'korrekt', 'jawohl', 'auf jeden fall', 'passt', 'das stimmt', 'ja genau',
    ],
    deny: [
      ['nein', 2.4], 'nö', 'nee', 'auf keinen fall', 'nicht wirklich', 'falsch',
      'negativ', 'quatsch', 'nein danke', 'keinesfalls', 'das ist falsch',
      'nein auf keinen fall',
    ],
  },

  keywords: {
    next: [['weiter', 1.5], ['nächste', 1.4], ['nächsten', 1.4], ['vorwärts', 1.4]],
    prev: [['zurück', 1.5], ['vorher', 1.4], ['vorherige', 1.4]],
    repeat: [['wiederholen', 1.5], ['wiederhole', 1.5], ['nochmal', 1.3]],
    clarify: [['erklären', 1.5], ['erklär', 1.4], ['verstehe', 1.2]],
    ingredients: [['zutaten', 1.7], ['zutat', 1.3]],
    ingredient_qty: [['wieviel', 1.5], ['menge', 1.4], ['viel', 1.2]],
    timer_start: [['timer', 1.4], ['wecker', 1.2], ['alarm', 1.2]],
    timer_stop: [['stoppe', 1.4], ['abbrechen', 1.4], ['brich', 1.3]],
    timer_status: [['restzeit', 1.5], ['übrig', 1.3], ['bleibt', 1.2]],
    temperature: [['temperatur', 2.0], ['ofen', 1.0], ['heiß', 1.3], ['grad', 1.2]],
    duration: [['dauer', 1.4], ['garzeit', 1.5], ['kochzeit', 1.5]],
    wait: [['warte', 1.5], ['moment', 1.2]],
    sleep: [['stumm', 1.4], ['still', 1.3], ['schlaf', 1.4]],
    quit: [['beenden', 1.4], ['fertig', 1.3], ['tschüss', 1.4]],
    thanks: [['danke', 1.6]],
    greet: [['hallo', 1.5], ['servus', 1.4], ['moin', 1.4]],
    affirm: [['ja', 1.5], ['genau', 1.3], ['stimmt', 1.3]],
    deny: [['nein', 1.5], ['falsch', 1.4]],
  },

  wordExtras: [
    'was', 'wie', 'welche', 'welcher', 'welchen', 'wo', 'wann', 'wer', 'warum',
    'ist', 'sind', 'hat', 'haben', 'muss', 'soll', 'kann', 'kannst', 'ich', 'du',
    'sie', 'wir', 'es', 'das', 'der', 'die', 'den', 'dem', 'ein', 'eine', 'einen',
    'und', 'oder', 'für', 'von', 'mit', 'ohne', 'mein', 'meine', 'mir', 'mich',
    'in', 'auf', 'an', 'zu', 'zum', 'zur', 'noch', 'schon', 'mal', 'bitte', 'schritt',
    'stelle', 'stellen', 'starte', 'starten', 'sage', 'sagen', 'lies', 'lesen',
    'gib', 'zeige', 'brauche', 'möchte', 'will', 'rezept', 'liste', 'zeit',
    'minuten', 'sekunden', 'stunden', 'temperatur', 'ofen', 'grad', 'zutaten',
    'fertig', 'übrig', 'restzeit',
  ],

  protectedWords: ['nein', 'nicht', 'kein', 'zwei', 'drei', 'schritt'],
};

export default pack;
