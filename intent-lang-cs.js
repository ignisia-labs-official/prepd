// intent-lang-cs.js - Czech language pack for intent-engine.
// Data only. Formal (vykání) and informal (tykání) address are both covered.

export const pack = {
  code: 'cs',
  name: 'Čeština',
  seg: 'space',
  fold: true,

  fillers: [
    'ehm', 'eh', 'hmm', 'no', 'prostě', 'prosim', 'prosím', 'hej', 'hele', 'hey',
    'like', 'ok', 'okay',
    'mohl bys', 'mohla bys', 'mohl byste', 'mohla byste', 'můžete', 'můžeš',
    'mohl bych', 'chtěl bych', 'chtěla bych', 'teď', 'ted', 'jako', 'teda',
    'preppy',
  ],

  wake: [
    'preppy', 'prepi', 'prepí', 'prepík', 'prepik', 'prepy', 'pepy', 'prep',
    'prepíčko', 'preppy bot', 'prep e',
  ],
  wakeStart: ['pretty', 'prep'],

  negators: ['ne', 'nikdy', 'neni', 'není', 'nezopakuj', 'nestartuj', 'nezastavuj'],

  connectors: ['a'],
  articles: [],
  conjunctions: ['a', 'pak', 'potom', 'taky', 'též'],

  allWords: ['všechny', 'všechno', 'vše', 'celý', 'celé', 'celou', 'kompletní', 'oba'],

  weights: {
    next: 3.0, prev: 3.0, first: 3.0, last: 3.0, goto: 3.0, repeat: 3.0, clarify: 3.2,
    ingredients: 3.0, ingredient_qty: 3.0, timer_start: 3.0, timer_stop: 3.0,
    timer_status: 3.2, temperature: 3.2, duration: 3.2, wait: 3.0, sleep: 3.0,
    quit: 3.0, thanks: 2.8, greet: 2.8, affirm: 2.8, deny: 2.8,
  },
  keywordWeights: {
    next: 1.5, prev: 1.5, repeat: 1.5, clarify: 1.5, ingredients: 1.7, ingredient_qty: 1.6,
    timer_start: 1.5, timer_stop: 1.5, timer_status: 1.5, temperature: 2.0, duration: 1.5,
    wait: 1.6, sleep: 1.6, quit: 1.6, thanks: 1.6, greet: 1.6, affirm: 1.6, deny: 1.6,
  },

  stepWords: ['krok', 'kroky', 'kroku', 'krokem', 'kroků', 'krokum', 'fázi', 'fáze'],
  stepHomophones: ['kork', 'krog'],
  gotoHomophones: { ctyry: 4, čtyry: 4, čtyri: 4, dve: 2, dvě: 2, tři: 3 },

  numbers: {
    nula: 0, jedna: 1, jeden: 1, jedno: 1, dva: 2, dvě: 2, dve: 2, tři: 3, tri: 3,
    čtyři: 4, čtyry: 4, ctyri: 4, pět: 5, pet: 5, šest: 6, sedm: 7, osm: 8, devět: 9,
    deset: 10, jedenáct: 11, dvanáct: 12, třináct: 13, čtrnáct: 14, patnáct: 15,
    šestnáct: 16, sedmnáct: 17, osmnáct: 18, devatenáct: 19,
    dvacet: 20, třicet: 30, čtyřicet: 40, padesát: 50, šedesát: 60, sedmdesát: 70,
    osmdesát: 80, devadesát: 90,
  },

  ordinals: {
    první: 1, prvni: 1, druhý: 2, druhy: 2, třetí: 3, treti: 3, čtvrtý: 4, ctvrty: 4,
    pátý: 5, paty: 5, šestý: 6, sesty: 6, sedmý: 7, sedmy: 7, osmý: 8, osmy: 8,
    devátý: 9, devaty: 9, desátý: 10, desaty: 10,
  },

  units: {
    hour: ['hodina', 'hodiny', 'hodin', 'hodinu', 'hodinou', 'hod'],
    min: ['minuta', 'minuty', 'minut', 'minutu', 'minutou', 'min'],
    sec: ['sekunda', 'sekundy', 'sekund', 'sekundu', 'vteřina', 'vteřiny', 'vteřin', 'sek'],
  },

  fractions: {
    půl: 0.5, pul: 0.5, 'půlku': 0.5, čtvrt: 0.25, ctvrt: 0.25, čtvrtinu: 0.25,
  },

  homophones: {
    tajmer: 'časovač', timer: 'časovač', tymr: 'časovač', casovak: 'časovač',
    kork: 'krok', krog: 'krok', krokk: 'krok',
    dalši: 'další', dalsi: 'další', dalsií: 'další',
    zpatki: 'zpátky', spet: 'zpět', zpet: 'zpět',
    pokracuj: 'pokračuj', pokracujte: 'pokračujte',
    ingrediencie: 'ingredience', ingredience: 'ingredience', surovina: 'suroviny',
    teplata: 'teplota', teplotas: 'teplota', teplottu: 'teplotu',
    zastavs: 'zastav', zastsav: 'zastav', coj: 'co', kolikq: 'kolik',
    minuta: 'minuta', minuty: 'minuty',
    hodyN: 'hodin',
  },

  phrases: {
    next: [
      'další krok', 'další krok prosím', 'jdi na další krok', 'přejdi na další krok',
      'posuň se dál', 'posuňte se dál', 'pokračuj', 'pokračujte', 'pokračovat',
      'jdi dál', 'jděte dál', 'jdeme dál', 'další prosím', 'další', 'pokračuj dál',
      'přejdi dál', 'další krokem', 'co dál', 'můžeš pokračovat', 'můžete pokračovat',
    ],
    prev: [
      'předchozí krok', 'předchozí', 'zpět', 'zpátky', 'jdi zpět', 'jděte zpět',
      'vrať se', 'vraťte se', 'krok zpět', 'jeden krok zpět', 'o krok zpět',
      'zpět na předchozí krok', 'vrátit se', 'jdi o krok zpět', 'posuň se zpět',
      'předchozí krok prosím', 'vezmi mě zpět',
    ],
    first: [
      'první krok', 'od začátku', 'začni znovu', 'začněte znovu', 'znovu od začátku',
      'na začátek', 'přejdi na začátek', 'první', 'od prvního kroku', 'začni od začátku',
      'restartuj recept', 'resetovat recept', 'vrať se na začátek', 'úplně první krok',
      'od nuly',
    ],
    last: [
      'poslední krok', 'poslední', 'na konec', 'přejdi na konec', 'konec receptu',
      'poslední krok receptu', 'skoč na konec', 'do konce', 'u konce', 'poslední krok prosím',
      'přejdi k poslednímu kroku',
    ],
    goto: [
      'jdi na krok', 'přejdi na krok', 'skoč na krok', 'na krok', 'přejdi na',
      'jdi na', 'ukaž krok', 'otevři krok', 'přeskoč na krok', 'přejdi ke kroku',
      ['zpět na krok', 3.2], 'přejdi na číslo kroku',
      ['krok', 1.6], ['krokem', 1.6], ['kroku', 1.6],
    ],
    repeat: [
      'zopakuj', 'zopakujte', 'zopakuj to', 'zopakujte to', 'ještě jednou',
      'řekni to znovu', 'řekněte to znovu', 'znovu', 'opakuj', 'opakovat',
      'co jsi říkal', 'co jste říkal', 'řekni to ještě jednou', 'znovu prosím',
      'promiň co',
    ],
    clarify: [
      'vysvětli', 'vysvětlete', 'vysvětli to', 'vysvětlete mi to', 'co to znamená',
      'jak to udělám', 'jak to mám udělat', 'nerozumím', 'nevím jak', 'jednodušeji',
      'řekni to jednodušeji', 'rozveď to', 'co tím myslíš', 'co tím myslíte',
      'vysvětli krok', 'nerozuměl jsem', 'řekni to jinak', 'ne vím jak',
    ],
    ingredients: [
      'co potřebuju', 'co potřebuji', 'ingredience', 'suroviny', 'jaké ingredience',
      'jaké suroviny', 'přečti ingredience', 'přečti suroviny', 'seznam ingrediencí',
      'co mám použít', 'co k tomu potřebuju', 'všechny ingredience', 'co je potřeba',
      'jaké suroviny potřebuju', 'přečti celý seznam', 'co tam patří',
      'řekni mi suroviny', 'celý seznam surovin', 'seznam surovin',
      'přečti celý seznam surovin', 'všechny suroviny v receptu',
    ],
    ingredient_qty: [
      'kolik', 'kolik je potřeba', 'kolik toho', 'kolik mám dát', 'jaké množství',
      'kolik potřebuju', 'kolik mám použít', 'jak moc', 'kolik gramů',
    ],
    timer_start: [
      'start časovače', 'spusť časovač', 'spusťte časovač', 'zapni časovač',
      'nastav časovač', 'nastav časovač na', 'dej mi časovač', 'časovač na',
      'budík za', 'připomeň mi za', 'odpočítávání', 'spusť odpočet', 'stopky',
      'nastav stopky', 'nový časovač', ['časovač', 2.2], ['stopky', 2.2],
    ],
    timer_stop: [
      'zastav časovač', 'zastavte časovač', 'vypni časovač', 'vypněte časovač',
      'zruš časovač', 'zruš všechny časovače', 'zastav všechny časovače',
      'vypni všechny časovače', 'ukonči časovač', 'zastav to', 'vypni to',
      'zruš to', 'zastav stopky', 'vypni budík', 'ukonči odpočet',
      ['stop', 1.7], ['zastav', 2.0],
    ],
    timer_status: [
      'kolik zbývá času', 'kolik času zbývá', 'kolik zbývá', 'zbývající čas',
      'jak dlouho ještě', 'kolik má časovač', 'je časovač hotový', 'stav časovače',
      'kolik zbývá na časovači', 'kolik minut zbývá', 'jak dlouho běží časovač',
      'zbývá ještě hodně',
    ],
    temperature: [
      'jaká teplota', 'na jakou teplotu', 'teplota trouby', 'jak horká trouba',
      'jaký stupeň', 'na kolik stupňů', 'jak nastavit troubu', 'jakou teplotu má trouba',
      'teplota', 'jak moc horko', 'na jaký stupeň', 'kolik stupňů',
    ],
    duration: [
      'jak dlouho to trvá', 'jak dlouho se to peče', 'jak dlouho to má trvat',
      'doba vaření', 'celkový čas', 'jak dlouho vařit', 'jak dlouho to bude trvat',
      'jak dlouho v troubě', 'kolik minut to trvá', 'doba', 'jak dlouho to pečeme',
      'jak dlouho se vaří',
    ],
    wait: [
      'počkej', 'počkejte', 'počkej chvilku', 'moment', 'chvilku', 'ještě ne',
      'zadrž', 'vydrž chvilku', 'nedělej nic', 'zastav na chvilku', 'ještě chvilku',
      'počkat', 'vydrž', 'ne tak rychle',
    ],
    sleep: [
      'přestaň poslouchat', 'přestaňte poslouchat', 'spi', 'vypni mikrofon',
      'ztiš se', 'buď zticha', 'ticho', 'režim spánku', 'přestaň naslouchat',
      'mlč', 'spánek', 'vypni se', 'dobrou noc',
    ],
    quit: [
      'ukonči vaření', 'ukončete vaření', 'skončit vaření', 'končím', 'jsem hotový',
      'jsem hotová', 'konec vaření', 'ukonči recept', 'zavři recept', 'už nevařím',
      'hotovo', 'to je všechno', 'skončeme', 'vypni recept',
    ],
    thanks: [
      'díky', 'děkuju', 'děkuji', 'mockrát děkuji', 'díky moc', 'děkuju mockrát',
      'super díky', 'díky za pomoc', 'velké díky', 'děkuji vám',
    ],
    greet: [
      'ahoj', 'dobrý den', 'dobré ráno', 'dobrý večer', 'čau', 'zdravím',
      'nazdar', 'halo', 'ahoj preppy', 'dobrý den preppy',
    ],
    affirm: [
      'ano', 'jo', 'jasně', 'správně', 'přesně', 'určitě', 'dobře', 'souhlasím',
      'to je ono', 'jistě', 'ano přesně', 'to je správně',
    ],
    deny: [
      'ne', 'vůbec ne', 'nesouhlasím', 'to je špatně', 'špatně', 'nechci',
      'ne díky', 'rozhodně ne', 'to ne', 'omyl', 'to není správně', 'ne ne',
      'to jsem nemyslel',
    ],
  },

  keywords: {
    next: [['další', 1.5], ['pokračuj', 1.5], ['dál', 1.2]],
    prev: [['zpět', 1.5], ['zpátky', 1.5], ['předchozí', 1.5]],
    repeat: [['zopakuj', 1.5], ['opakuj', 1.4], ['znovu', 1.4]],
    clarify: [['vysvětli', 1.5]],
    ingredients: [['ingredience', 1.7], ['suroviny', 1.7], ['surovina', 1.3]],
    ingredient_qty: [['kolik', 1.6], ['množství', 1.4]],
    timer_start: [['časovač', 1.5], ['stopky', 1.3]],
    timer_stop: [['zruš', 1.4], ['vypni', 1.3]],
    timer_status: [['zbývá', 1.5]],
    temperature: [['teplota', 2.0], ['trouba', 1.2], ['stupňů', 1.5]],
    duration: [['doba', 1.4], ['trvá', 1.4]],
    wait: [['počkej', 1.6], ['moment', 1.2], ['chvilku', 1.3]],
    sleep: [['mikrofon', 1.4], ['ticho', 1.4]],
    quit: [['končím', 1.6], ['hotovo', 1.2]],
    thanks: [['díky', 1.6], ['děkuju', 1.6], ['děkuji', 1.6]],
    greet: [['ahoj', 1.6], ['zdravím', 1.4]],
    affirm: [['ano', 1.5], ['jasně', 1.4]],
    deny: [['ne', 1.4], ['špatně', 1.4]],
  },

  wordExtras: [
    'co', 'jak', 'jaký', 'jaká', 'jaké', 'kolik', 'kde', 'kdy', 'proč', 'kdo',
    'je', 'jsou', 'to', 'ten', 'ta', 'se', 'si', 'mi', 'mě', 'můj', 'moje',
    'na', 'do', 'v', 've', 's', 'se', 'za', 'po', 'pro', 'u', 'od', 'k', 'ke',
    'chci', 'nechci', 'nemůžu', 'nevím', 'nemusím', 'mám', 'dám', 'dej', 'ukaž', 'řekni',
    'přečti', 'nastav', 'spusť', 'zastav', 'vypni', 'zapni', 'jdi', 'přejdi',
    'konec', 'začátek', 'recept', 'vaření', 'vodu', 'vody', 'sůl', 'cukr',
  ],

  protectedWords: ['ne', 'ano', 'stop', 'krok', 'půl', 'čtvrt'],
};

export default pack;
