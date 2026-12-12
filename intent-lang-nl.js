// intent-lang-nl.js - Dutch language pack for intent-engine.
// Data only. The engine compiles this into Maps/Sets once, at pack load.
// Both formal (u) and informal (je/jij) address are covered.

export const pack = {
  code: 'nl',
  name: 'Dutch',
  seg: 'space',
  fold: true,

  fillers: [
    'eh', 'uh', 'um', 'hmm', 'nou', 'tja', 'oke', 'okay', 'ok', 'graag',
    'alsjeblieft', 'alstublieft', 'kun je', 'kan je', 'kunt u', 'zou je',
    'zou u', 'wil je', 'wilt u', 'ik wil', 'ik wil graag', 'mag ik',
    'even snel', 'gewoon', 'dus', 'nou ja', 'hoor', 'he', 'hey',
    'kom op', 'preppy', 'prepi', 'weet je',
  ],

  wake: [
    'preppy', 'prepi', 'preppie', 'preppi', 'peppy', 'prep i', 'prep e',
    'prep', 'prepp', 'preppy bot',
  ],
  wakeStart: ['prettig'],

  negators: ['niet', 'nooit', 'geen'],

  connectors: ['en'],
  articles: ['de', 'het', 'een'],
  conjunctions: ['en', 'dan', 'ook'],

  allWords: ['alle', 'alles', 'hele', 'complete', 'volledige', 'beide', 'geheel'],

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

  stepWords: ['stap', 'stappen', 'stapje', 'punt', 'instructie', 'instructies', 'deel'],
  stepHomophones: ['stapp'],
  gotoHomophones: { voor: 4, foor: 4, to: 2 },

  numbers: {
    nul: 0, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8,
    negen: 9, tien: 10, elf: 11, twaalf: 12, dertien: 13, veertien: 14, vijftien: 15,
    zestien: 16, zeventien: 17, achttien: 18, negentien: 19, twintig: 20,
    eenentwintig: 21, tweeëntwintig: 22, drieëntwintig: 23, vierentwintig: 24,
    vijfentwintig: 25, zesentwintig: 26, zevenentwintig: 27, achtentwintig: 28,
    negenentwintig: 29,
    dertig: 30, eenendertig: 31, tweeëndertig: 32, drieëndertig: 33, vierendertig: 34,
    vijfendertig: 35, zesendertig: 36, zevenendertig: 37, achtendertig: 38,
    negenendertig: 39,
    veertig: 40, eenenveertig: 41, tweeënveertig: 42, drieënveertig: 43,
    vierenveertig: 44, vijfenveertig: 45, zesenveertig: 46, zevenenveertig: 47,
    achtenveertig: 48, negenenveertig: 49,
    vijftig: 50, eenenvijftig: 51, tweeënvijftig: 52, drieënvijftig: 53,
    vierenvijftig: 54, vijfenvijftig: 55, zesenvijftig: 56, zevenenvijftig: 57,
    achtenvijftig: 58, negenenvijftig: 59,
    zestig: 60, eenenzestig: 61, tweeënzestig: 62, drieënzestig: 63, vierenzestig: 64,
    vijfenzestig: 65, zesenzestig: 66, zevenenzestig: 67, achtenzestig: 68,
    negenenzestig: 69,
    zeventig: 70, eenenzeventig: 71, tweeënzeventig: 72, drieënzeventig: 73,
    vierenzeventig: 74, vijfenzeventig: 75, zesenzeventig: 76, zevenenzeventig: 77,
    achtenzeventig: 78, negenenzeventig: 79,
    tachtig: 80, eenentachtig: 81, tweeëntachtig: 82, drieëntachtig: 83,
    vierentachtig: 84, vijfentachtig: 85, zesentachtig: 86, zevenentachtig: 87,
    achtentachtig: 88, negenentachtig: 89,
    negentig: 90, eenennegentig: 91, tweeënnegentig: 92, drieënnegentig: 93,
    vierennegentig: 94, vijfennegentig: 95, zesennegentig: 96, zevenennegentig: 97,
    achtennegentig: 98, negenennegentig: 99,
  },

  ordinals: {
    eerste: 1, tweede: 2, derde: 3, vierde: 4, vijfde: 5, zesde: 6, zevende: 7,
    achtste: 8, negende: 9, tiende: 10, elfde: 11, twaalfde: 12,
  },

  units: {
    hour: ['uur', 'uren', 'uurtje'],
    min: ['minuut', 'minuten', 'min'],
    sec: ['seconde', 'seconden', 'sec'],
  },

  fractions: {
    half: 0.5, halve: 0.5, anderhalf: 1.5, kwart: 0.25,
  },

  homophones: {
    volgent: 'volgende', volgendee: 'volgende', vorrige: 'vorige', vorrig: 'vorige',
    teruk: 'terug', trugg: 'terug', verdeer: 'verder',
    herhaalt: 'herhaal', herhalen: 'herhaal', stopt: 'stop', stoppen: 'stop',
    timmer: 'timer', tymer: 'timer', taimer: 'timer', minute: 'minuten',
    minuutje: 'minuut', sekonden: 'seconden', seconde: 'seconden',
    tempatuur: 'temperatuur', temperateur: 'temperatuur',
    ingredient: 'ingredienten', ingredientn: 'ingredienten', ungredeinten: 'ingredienten',
    bedank: 'bedankt', dankjwel: 'dankjewel', halloo: 'hallo', hooi: 'hoi',
    wagt: 'wacht', wachten: 'wacht', waarm: 'warm', graaden: 'graden',
    klaarr: 'klaar', stopt: 'stop', vijfs: 'vijf', staps: 'stap', zekers: 'zeker',
    goeds: 'goed', gradens: 'graden', wachts: 'wacht', eier: 'eieren',
    timmers: 'timer', timers: 'timer', goede: 'goede', niets: 'niet', herhaals: 'herhaal',
  },

  phrases: {
    next: [
      'volgende', 'volgende stap', 'ga verder', 'verder', 'doorgaan', 'ga door',
      'verder gaan', 'naar de volgende stap', 'volgende stapje',
      'ga naar de volgende', 'vervolgens', 'de volgende', 'ga maar verder',
      'volgende stap graag', 'door naar de volgende stap', 'en verder',
    ],
    prev: [
      'vorige', 'vorige stap', 'terug', 'ga terug', 'een stap terug',
      'terug naar de vorige stap', 'vorige stapje', 'teruggaan',
      'ga een stap terug', 'terug graag', 'weer terug', 'stap terug',
      'terug naar de vorige',
    ],
    first: [
      'eerste stap', 'begin opnieuw', 'opnieuw beginnen', 'helemaal opnieuw',
      'vanaf het begin', 'naar het begin', 'start opnieuw', 'reset',
      'eerste stapje', 'terug naar het begin', 'begin maar opnieuw',
      'weer bij het begin', 'vanaf de eerste stap',
    ],
    last: [
      'laatste stap', 'naar de laatste stap', 'naar het einde', 'het einde',
      'sla het einde over', 'laatste stapje',
      'ga naar het einde', 'de laatste stap', 'sla naar het einde',
    ],
    goto: [
      'ga naar stap', 'naar stap', 'spring naar stap', 'ga naar stap nummer',
      'breng me naar stap', 'terug naar stap', ['stap', 1.4], 'ga naar',
      'spring naar', 'stap nummer', 'ga naar de stap',
      ['tweede stap', 2.9], ['derde stap', 2.9], ['vierde stap', 2.9],
      ['vijfde stap', 2.9], ['zesde stap', 2.9], ['zevende stap', 2.9],
      ['achtste stap', 2.9], ['negende stap', 2.9], ['tiende stap', 2.9],
    ],
    repeat: [
      'herhaal', 'herhaal dat', 'nog een keer', 'nog eens', 'opnieuw',
      'zeg dat nog eens', 'kun je dat herhalen', 'herhaal de stap',
      'wat zei je', 'pardon', 'sorry', 'ik heb het niet gehoord',
      'zeg het nog eens', 'herhaal het', 'nog een keer alsjeblieft',
    ],
    clarify: [
      'leg uit', 'wat bedoel je', 'wat betekent dat', 'hoe doe ik dat',
      'ik snap het niet', 'ik begrijp het niet', 'simpeler',
      'in simpele woorden', 'leg de stap uit', 'wat moet ik doen',
      'verduidelijk', 'leg dat uit', 'leg dit uit', 'leg het uit',
      'leg dat eens uit', 'leg het eens uit', 'leg eens uit',
      'ik snap het niet helemaal', 'wat houdt dat in', 'kun je dat uitleggen',
      'uitleggen', 'dat uitleggen', 'ik volg het niet', 'ik wil het begrijpen',
    ],
    ingredients: [
      'wat heb ik nodig', 'welke ingrediënten', 'ingrediënten',
      'ingrediëntenlijst', 'lees de ingrediënten', 'lees de ingrediëntenlijst',
      'wat gaat erin', 'laat de ingrediënten zien', 'de hele lijst',
      'lees de hele lijst', 'noem alle ingrediënten',       'wat is er nodig', 'wat heb ik nodig voor deze stap', 'alle ingrediënten',
      'ingrediënten voor deze stap', 'lees de lijst voor',
      'de complete lijst', 'lees de complete ingrediëntenlijst', 'de hele ingrediëntenlijst',
      'complete ingrediëntenlijst', 'welke ingrediënten voor deze stap',
    ],
    ingredient_qty: [
      'hoeveel', 'hoeveel van', 'hoeveel heb ik nodig',
      'hoeveel moet ik gebruiken', 'welke hoeveelheid', 'hoeveel ervan',
      'hoeveel stuks', 'hoeveel gram', 'hoeveel is dat',
    ],
    timer_start: [
      'start de timer', 'zet een timer', 'zet de timer', 'timer voor',
      'zet een timer voor', 'start een timer voor', 'een timer van',
      'nieuwe timer', 'wek me over', 'aftellen', 'alarm over',
      ['timer', 2.2], 'zet een kookwekker', 'kookwekker voor',
      'start het aftellen', 'zet de kookwekker',
    ],
    timer_stop: [
      'stop de timer', 'zet de timer uit', 'stop alle timers',
      'annuleer de timer', 'verwijder de timer', 'stop met aftellen',
      'stop de wekker', 'zet de wekker uit', 'stop alles',
      ['stop', 1.7], 'annuleer alle timers', 'timer uit', 'zet alle timers uit',
    ],
    timer_status: [
      'hoeveel tijd is er over', 'hoe lang nog', 'hoeveel tijd nog',
      'resterende tijd', 'hoeveel tijd rest', 'is de timer klaar',
      'hoe lang duurt de timer nog', 'check de timer',
      'hoeveel tijd staat er nog', 'hoeveel tijd nog op de timer',
      'hoeveel tijd heb ik nog', 'hoe lang moet de timer nog',
    ],
    temperature: [
      'welke temperatuur', 'hoe warm', 'op welke temperatuur',
      'oventemperatuur', 'hoe heet', 'welke stand', 'hoe warm moet de oven',
      'op hoeveel graden', 'temperatuur', 'welke temperatuur moet de oven',
      'hoe heet moet de oven', 'op welke stand',
    ],
    duration: [
      'hoe lang duurt dit', 'hoe lang duurt het', 'kooktijd', 'totale tijd',
      'hoe lang moet ik dit koken', 'hoe lang in de oven',
      'hoe lang duurt deze stap', 'hoeveel tijd kost het', 'duur',
      'hoe lang moet dit in de oven', 'hoe lang duurt het koken',
    ],
    wait: [
      'wacht', 'wacht even', 'even wachten', 'een moment', 'een seconde',
      'nog niet', 'niet verder gaan', 'wacht eens', 'rustig aan',
      'geef me een seconde', 'even stil', 'wacht nog even', 'niet nu',
      'nog even wachten',
    ],
    sleep: [
      'stop met luisteren', 'ga slapen', 'slaapstand', 'stil', 'wees stil',
      'mute', 'microfoon uit', 'zwijg', 'stilte', 'niet meer luisteren',
      'doe de microfoon uit', 'hou je stil',
    ],
    quit: [
      'stop met koken', 'afsluiten', 'sluit het recept', 'ik ben klaar met koken',
      'ik ben klaar', 'klaar met koken', 'stop het recept',
      'beëindig het recept', 'tot ziens', 'doei', 'sluit af', 'einde recept',
      'stop de kookmodus', 'we zijn klaar',
    ],
    thanks: [
      'bedankt', 'dank je', 'dank u', 'dankjewel', 'heel erg bedankt',
      'bedankt hoor', 'dank je wel', 'enorm bedankt', 'bedankt voor de hulp',
    ],
    greet: [
      'hallo', 'hoi', 'goedemorgen', 'goedemiddag', 'goedenavond', 'hoi daar',
      'hallo daar', 'goedendag', 'hoi preppy', 'hallo preppy',
      'goede morgen', 'goede middag', 'goede avond',
    ],
    affirm: [
      'ja', 'jazeker', 'klopt', 'correct', 'inderdaad', 'precies', 'zeker',
      'natuurlijk', 'prima', 'dat klopt', 'ja graag', 'helemaal goed',
      'goed zo', 'klopt helemaal',
    ],
    deny: [
      'nee', 'nee hoor', 'niet waar', 'fout', 'ongelijk', 'zeker niet',
      'nee bedankt', 'absoluut niet', 'niet goed', 'echt niet', 'geen denken aan',
      'dat klopt niet', 'klopt niet',
    ],
  },

  keywords: {
    next: [['volgende', 1.5], ['verder', 1.4], ['doorgaan', 1.4], ['door', 1.2]],
    prev: [['vorige', 1.5], ['terug', 1.5]],
    repeat: [['herhaal', 1.5], ['opnieuw', 1.4], ['nog', 1.0]],
    clarify: [['uit', 0.8], ['uitleg', 1.4], ['snap', 1.3], ['bedoel', 1.3]],
    ingredients: [['ingrediënten', 1.7], ['ingrediënt', 1.4], ['lijst', 1.2]],
    ingredient_qty: [['hoeveel', 1.6], ['hoeveelheid', 1.6]],
    timer_start: [['timer', 1.4], ['kookwekker', 1.4], ['wekker', 1.2]],
    timer_stop: [['annuleer', 1.5], ['stop', 1.3], ['uit', 0.8]],
    timer_status: [['resterende', 1.4], ['over', 1.0], ['rest', 1.2]],
    temperature: [['temperatuur', 2.0], ['oven', 1.0], ['graden', 1.4], ['heet', 1.2]],
    duration: [['duur', 1.4], ['kooktijd', 1.4], ['duurt', 1.3]],
    wait: [['wacht', 1.6], ['moment', 1.2], ['seconde', 1.2], ['rustig', 1.2]],
    sleep: [['stil', 1.5], ['silence', 1.3], ['microfoon', 1.4], ['slapen', 1.3]],
    quit: [['klaar', 1.3], ['afsluiten', 1.5], ['stop', 1.3]],
    thanks: [['bedankt', 1.6], ['dank', 1.5]],
    greet: [['hallo', 1.6], ['hoi', 1.5], ['goedemorgen', 1.5]],
    affirm: [['ja', 1.6], ['klopt', 1.4], ['precies', 1.4]],
    deny: [['nee', 1.6], ['fout', 1.4]],
  },

  wordExtras: [
    'wat', 'welke', 'hoe', 'wanneer', 'waar', 'wie', 'waarom', 'is', 'zijn',
    'ik', 'je', 'jij', 'u', 'me', 'mijn', 'we', 'wij', 'het', 'dat', 'dit',
    'er', 'van', 'in', 'op', 'bij', 'met', 'voor', 'naar', 'aan', 'om',
    'nodig', 'moet', 'kan', 'mag', 'wil', 'doe', 'doen', 'zet', 'start',
    'lees', 'laat', 'noem', 'geef', 'ga', 'spring', 'breng', 'leg',
    'boter', 'suiker', 'eieren', 'melk', 'bloem', 'ui', 'knoflook', 'zout',
    'minuut', 'minuten', 'uur', 'uren', 'seconde', 'seconden', 'ende', 'einde',
  ],

  protectedWords: ['nee', 'niet', 'nooit', 'stop', 'stap', 'eerste', 'laatste', 'twee', 'drie'],
};

export default pack;
