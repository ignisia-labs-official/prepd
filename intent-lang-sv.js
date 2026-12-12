// intent-lang-sv.js - Swedish pack for intent-engine.
// Data only. Covers du/ni address and written-together numerals (tjugofem).

export const pack = {
  code: 'sv',
  name: 'Svenska',
  seg: 'space',
  fold: true,

  fillers: [
    'öh', 'eh', 'hmm', 'mmm', 'alltså', 'liksom', 'typ', 'va', 'nu', 'bara',
    'snälla', 'kan du', 'skulle du kunna', 'kan du snälla', 'varsågod',
    'okej', 'ok', 'ju', 'väl', 'preppy', 'er', 'asså', 'hey',
  ],

  wake: [
    'preppy', 'preppie', 'preppis', 'peppy', 'prepi', 'prep', 'prepp',
    'prep py', 'preppy s',
  ],
  wakeStart: [],

  negators: ['inte', 'aldrig', 'nej', 'ej'],

  connectors: ['och'],
  articles: ['en', 'ett', 'den', 'det'],
  conjunctions: ['och', 'sen', 'sedan'],

  allWords: ['alla', 'allt', 'hela', 'samtliga', 'kompletta', 'fullständiga'],

  weights: {
    next: 3.0, prev: 3.0, first: 3.0, last: 3.0, goto: 3.0, repeat: 3.0, clarify: 3.2,
    ingredients: 3.0, ingredient_qty: 2.8, timer_start: 3.0, timer_stop: 3.0,
    timer_status: 3.2, temperature: 3.2, duration: 3.2, wait: 3.0, sleep: 3.0,
    quit: 3.0, thanks: 2.8, greet: 2.8, affirm: 2.8, deny: 2.8,
  },
  keywordWeights: {
    next: 1.5, prev: 1.5, repeat: 1.5, clarify: 1.5, ingredients: 1.7, ingredient_qty: 1.6,
    timer_start: 1.5, timer_stop: 1.5, timer_status: 1.6, temperature: 2.0, duration: 1.5,
    wait: 1.6, sleep: 1.6, quit: 1.6, thanks: 1.6, greet: 1.6, affirm: 1.6, deny: 1.6,
  },

  stepWords: ['steg', 'steget', 'stegen', 'moment', 'momentet', 'nummer'],
  stepHomophones: ['stek'],
  gotoHomophones: { för: 4, fyra: 4 },

  numbers: {
    'noll': 0, 'ett': 1, 'en': 1, 'två': 2, 'tre': 3, 'fyra': 4, 'fem': 5,
    'sex': 6, 'sju': 7, 'åtta': 8, 'nio': 9, 'tio': 10, 'elva': 11, 'tolv': 12,
    'tretton': 13, 'fjorton': 14, 'femton': 15, 'sexton': 16, 'sjutton': 17,
    'arton': 18, 'nitton': 19,
    'tjugo': 20, 'trettio': 30, 'fyrtio': 40, 'femtio': 50, 'sextio': 60,
    'sjuttio': 70, 'åttio': 80, 'nittio': 90,
    'tjugoett': 21, 'tjugotvå': 22, 'tjugotre': 23, 'tjugofyra': 24,
    'tjugofem': 25, 'tjugosex': 26, 'tjugosju': 27, 'tjugoåtta': 28, 'tjugonio': 29,
    'trettioett': 31, 'trettiotvå': 32, 'trettiofem': 35, 'fyrtiofem': 45,
    'femtiofem': 55, 'sextiofem': 65, 'sjuttiofem': 75, 'åttiofem': 85, 'nittiofem': 95,
  },

  ordinals: {
    'första': 1, 'andra': 2, 'tredje': 3, 'fjärde': 4, 'femte': 5,
    'sjätte': 6, 'sjunde': 7, 'åttonde': 8, 'nionde': 9, 'tionde': 10,
    '1': 1, '2': 2, '3': 3, '4': 4, '5': 5,
  },

  units: {
    hour: ['timme', 'timmar'],
    min: ['minut', 'minuter'],
    sec: ['sekund', 'sekunder'],
  },

  fractions: {
    'halv': 0.5, 'halvt': 0.5, 'kvart': 0.25, 'kvarts': 0.25,
  },

  homophones: {
    'nasta': 'nästa', 'nästa': 'nästa', 'nasta steg': 'nästa steg',
    'tillbaks': 'tillbaka', 'tillbakas': 'tillbaka', 'backa': 'backa',
    'upprepa': 'upprepa', 'upprepa det': 'upprepa det', 'upprepar': 'upprepa',
    'ingredienser': 'ingredienser', 'ingridienser': 'ingredienser',
    'ingridiens': 'ingrediens', 'ingrediens': 'ingrediens',
    'temperatur': 'temperatur', 'tempratur': 'temperatur', 'temp': 'temperatur',
    'timer': 'timer', 'timern': 'timer', 'timers': 'timers', 'timmar': 'timmar',
    'minut': 'minut', 'minuter': 'minuter', 'min': 'min',
    'sekund': 'sekund', 'sekunder': 'sekunder',
    'starta': 'starta', 'start': 'starta', 'stoppa': 'stoppa',
    'stang': 'stäng', 'sluta': 'sluta', 'forklara': 'förklara',
    'forklar': 'förklara', 'forstar': 'förstår', 'forsta': 'första',
    'mycket': 'mycket', 'manga': 'många', 'mangd': 'mängd',
    'tack': 'tack', 'hej': 'hej', 'ja': 'ja', 'nej': 'nej',
    'sista': 'sista', 'forsta': 'första', 'tredje': 'tredje',
    'behöv': 'behövs', 'behov': 'behövs',
    'fjarde': 'fjärde', 'femte': 'femte', 'sjunde': 'sjunde', 'andra': 'andra',
    'tjugo fem': 'tjugofem', 'tjugo fem minuter': 'tjugofem minuter',
  },

  phrases: {
    next: [
      'nästa steg', 'nästa', 'gå vidare', 'fortsätt', 'vidare', 'nästa moment',
      'gå till nästa steg', 'fortsätt framåt', 'nästa steg tack', 'gå vidare till nästa',
      'fortsätt till nästa', 'nästa punkt', 'ta nästa steg',
    ],
    prev: [
      'föregående steg', 'tillbaka', 'gå tillbaka', 'backa', 'föregående',
      'ett steg tillbaka', 'gå tillbaka ett steg', 'tillbaka till föregående',
      'gå bakåt', 'bakåt', 'ta ett steg tillbaka', 'tillbaka igen',
    ],
    first: [
      'första steget', 'börja om', 'från början', 'gå till början', 'till början',
      'börja från början', 'starta om', 'backa till början', 'allra första steget',
      'gå till första steget', 'första steget igen', 'första steg',
    ],
    last: [
      'sista steget', 'sista', 'gå till slutet', 'till slutet', 'sista momentet',
      'hoppa till slutet', 'slutet', 'allra sista steget', 'gå till sista steget',
      'sista steg',
    ],
    goto: [
      'gå till steg', 'hoppa till steg', 'till steg', 'steg nummer', 'gå till',
      'hoppa till', ['steg', 1.7], ['steget', 1.7], ['stegen', 1.6], 'nummer steg',
    ],
    repeat: [
      'upprepa', 'upprepa det', 'säg igen', 'säg det igen', 'igen', 'en gång till',
      'vad sa du', 'kan du upprepa', 'upprepa igen', 'hörde inte', 'säg om det',
      'kan du säga det igen', 'upprepa steget',
    ],
    clarify: [
      'förklara', 'förklara det', 'vad menar du', 'hur gör jag', 'förstår inte',
      'jag förstår inte', 'förklara igen', 'enklare', 'förklara steget',
      'vad betyder det', 'hur ska jag göra', 'förklara enklare', 'jag fattar inte',
    ],
    ingredients: [
      'vad behöver jag', 'ingredienser', 'vilka ingredienser', 'läs ingredienserna',
      'ingredienslistan', 'vad ingår', 'vilka ingredienser behöver jag',
      'läs upp ingredienserna', 'vad behövs', 'ingredienserna för steget',
      'läs ingredienslistan', 'läs alla ingredienser', 'alla ingredienserna',
      'läs hela listan', 'läsa ingredienserna', 'vad behövs i det här steget',
      'läs alla ingredienserna',
    ],
    ingredient_qty: [
      'hur mycket', ['hur många', 2.4], 'hur mycket av', 'vilken mängd',
      'hur mycket behöver jag', 'hur många behöver jag', 'hur mycket ska jag ta',
      'vilken mängd behövs', 'hur mycket ska jag använda',
    ],
    timer_start: [
      'starta timern', 'sätt en timer', 'sätt timer', 'starta en timer', 'timer',
      'ställ en timer', 'sätt en timer på', 'starta timern på', 'tidtagning',
      'starta tidtagning', 'alarm på', 'sätt igång timern', 'ny timer',
    ],
    timer_stop: [
      'stoppa timern', 'stäng av timern', 'avbryt timern', 'stoppa alla timers',
      'stoppa larmet', 'stäng av larmet', 'avbryt alla timers', 'ta bort timern',
      'stäng av alla timers', 'avbryt larmet', ['stoppa', 1.7],
    ],
    timer_status: [
      'hur mycket tid är kvar', 'hur lång tid är det kvar', 'tid kvar',
      'återstående tid', 'hur länge är det kvar', 'när är timern klar',
      'hur mycket är kvar', 'kvar på timern', 'hur lång tid kvar',
    ],
    temperature: [
      'vilken temperatur', 'hur varmt', 'vilken värme', 'ugnstemperatur',
      'vilken ugnstemperatur', 'hur varmt ska ugnen vara', 'vilken grad',
      'vilken inställning', 'vilken temperatur ska ugnen ha', 'hur varm ugnen',
      'vilken värme ska det vara',
    ],
    duration: [
      'hur lång tid tar det', 'hur länge tar det', 'tillagningstid', 'total tid',
      'hur länge ska det vara', 'hur länge ska jag koka', 'hur lång tid tar steget',
      'hur länge tillagas det', 'hur lång tid behövs', 'koktid',
    ],
    wait: [
      'vänta', 'vänta lite', 'ett ögonblick', 'en sekund', 'en stund', 'inte än',
      'vänta en sekund', 'stanna', 'vänta lite grann', 'ta det lugnt',
      'vänta ett tag', 'gå inte vidare',
    ],
    sleep: [
      'sluta lyssna', 'sov', 'tyst', 'var tyst', 'stäng av mikrofonen',
      'tyst läge', 'sluta lyssna på mig', 'mikrofon av', 'tiga', 'var tyst nu',
      'sluta lyssna nu',
    ],
    quit: [
      'sluta laga mat', 'avsluta', 'stäng av', 'jag är klar', 'färdig',
      'avsluta receptet', 'sluta', 'hej då', 'lägg ner', 'jag är färdig',
      'avsluta matlagningen', 'det är klart',
    ],
    thanks: [
      'tack', 'tack så mycket', 'tusen tack', 'tackar', 'tack för hjälpen',
      'man tackar', 'tack snälla', 'stort tack', 'tack så jättemycket',
    ],
    greet: [
      'hej', 'hej hej', 'god morgon', 'god kväll', 'god eftermiddag', 'hej där',
      'hallå', 'tjena', 'god dag', 'hejsan',
    ],
    affirm: [
      'ja', 'japp', 'ja precis', 'stämmer', 'absolut', 'visst', 'det stämmer',
      'så är det', 'ja tack', 'precis', 'ja visst',
    ],
    deny: [
      'nej', 'nä', 'nej tack', 'fel', 'det stämmer inte', 'nej det vill jag inte',
      'absolut inte', 'nej aldrig', 'nix', 'nej tack inte',
    ],
  },

  keywords: {
    next: [['nästa', 1.5], ['vidare', 1.4]],
    prev: [['tillbaka', 1.5], ['föregående', 1.5]],
    repeat: [['upprepa', 1.5], ['igen', 1.4]],
    clarify: [['förklara', 1.5]],
    ingredients: [['ingredienser', 1.7], ['ingredienserna', 1.7], ['ingredienslista', 1.6]],
    ingredient_qty: [['mycket', 1.3], ['många', 1.3], ['mängd', 1.4]],
    timer_start: [['timer', 1.5], ['tidtagning', 1.5]],
    timer_stop: [['avbryt', 1.5], ['stoppa', 1.5]],
    timer_status: [['kvar', 1.5], ['återstående', 1.4]],
    temperature: [['temperatur', 2.0], ['varmt', 1.5], ['ugnen', 1.3]],
    duration: [['koktid', 1.4], ['tillagningstid', 1.5]],
    wait: [['vänta', 1.5], ['ögonblick', 1.3]],
    sleep: [['tyst', 1.5], ['mikrofonen', 1.4]],
    quit: [['avsluta', 1.5], ['klar', 1.3]],
    thanks: [['tack', 1.6], ['tackar', 1.5]],
    greet: [['hej', 1.5], ['hallå', 1.5]],
    affirm: [['ja', 1.4], ['stämmer', 1.5]],
    deny: [['nej', 1.5], ['fel', 1.4]],
    last: [['sista', 1.5]],
    first: [['första', 1.5]],
  },

  wordExtras: [
    'vad', 'hur', 'vilken', 'vilka', 'när', 'var', 'jag', 'du', 'ni', 'vi',
    'mig', 'dig', 'det', 'den', 'här', 'där', 'och', 'i', 'på', 'till', 'från',
    'med', 'utan', 'är', 'var', 'ska', 'kan', 'behöver', 'behövs', 'gör',
    'göra', 'läs', 'säg', 'sätt', 'starta', 'stoppa', 'stäng', 'sluta',
    'steg', 'steget', 'stegen', 'moment', 'momentet', 'timer', 'timern',
    'timmar', 'minut', 'minuter', 'sekund', 'sekunder', 'ugn', 'ugnen',
    'värme', 'grad', 'grader', 'tid', 'kvar', 'klar', 'lite', 'mycket',
    'många', 'igen', 'om', 'inte', 'ja', 'nej', 'tack', 'hej',
  ],

  protectedWords: ['nej', 'inte', 'en', 'ett', 'ja', 'steg'],
};

export default pack;
