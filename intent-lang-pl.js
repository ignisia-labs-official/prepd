// intent-lang-pl.js - Polish language pack for intent-engine.
// Data only. The engine compiles this into Maps at pack load.

export const pack = {
  code: 'pl',
  name: 'Polish',
  seg: 'space',
  fold: true,

  fillers: [
    'em', 'eee', 'hmm', 'no', 'proszę', 'prosze', 'proszę cię', 'czy możesz',
    'czy możecie', 'możesz', 'możecie', 'hej', 'okej', 'ok', 'więc', 'wiec',
    'po prostu', 'jakby', 'słuchaj', 'słuchajcie', 'właściwie', 'no więc',
    'dobra', 'no dobra', 'kurczę',
  ],

  // wake name "Preppy" as Polish STT hears it
  wake: [
    'preppy', 'prepi', 'preppi', 'prepii', 'pepi', 'pre p', 'prepi bot',
    'prepik', 'prepi boks',
  ],
  wakeStart: ['prepi', 'pepi'],

  negators: ['nie', 'nigdy', 'wcale'],

  connectors: ['i'],
  // Polish has no articles; 'na' lets "minutnik na godzinę" reach the unit
  articles: ['na'],
  conjunctions: ['i', 'potem', 'następnie', 'oraz', 'także'],

  allWords: ['wszystkie', 'wszystko', 'cały', 'całą', 'całego', 'pełna', 'pełny', 'kompletny'],

  weights: {
    next: 3.0, prev: 3.0, first: 3.0, last: 3.0, goto: 3.0, repeat: 3.0, clarify: 3.2,
    ingredients: 3.0, ingredient_qty: 3.0, timer_start: 3.0, timer_stop: 3.0,
    timer_status: 3.2, temperature: 3.2, duration: 3.2, wait: 3.0, sleep: 3.0,
    quit: 3.0, thanks: 2.8, greet: 2.8, affirm: 2.8, deny: 2.8,
  },
  keywordWeights: {
    next: 1.5, prev: 1.5, repeat: 1.5, clarify: 1.5, ingredients: 1.7,
    timer_start: 1.4, timer_stop: 1.5, timer_status: 1.5, temperature: 2.0,
    duration: 1.4, wait: 1.6, sleep: 1.6, quit: 1.6, thanks: 1.6, greet: 1.6,
    affirm: 1.6, deny: 1.6,
  },

  stepWords: [
    'krok', 'kroku', 'krokiem', 'kroki', 'kroków', 'etap', 'etapu', 'etapie',
    'punkt', 'punktu', 'punkcie', 'instrukcja',
  ],
  stepHomophones: ['krok.'],
  gotoHomophones: { 'dwa': 2 },

  numbers: {
    zero: 0, jeden: 1, jedna: 1, jedno: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4,
    pięć: 5, sześć: 6, siedem: 7, osiem: 8, dziewięć: 9, dziesięć: 10,
    jedenaście: 11, dwanaście: 12, trzynaście: 13, czternaście: 14,
    piętnaście: 15, szesnaście: 16, siedemnaście: 17, osiemnaście: 18,
    dziewiętnaście: 19, dwadzieścia: 20, trzydzieści: 30, czterdzieści: 40,
    pięćdziesiąt: 50, sześćdziesiąt: 60, siedemdziesiąt: 70,
    osiemdziesiąt: 80, dziewięćdziesiąt: 90,
  },

  ordinals: {
    pierwszy: 1, pierwsza: 1, pierwszego: 1, drugi: 2, druga: 2, drugiego: 2,
    trzeci: 3, trzecia: 3, trzeciego: 3, czwarty: 4, czwarta: 4, czwartego: 4,
    piąty: 5, piąta: 5, piątego: 5, szósty: 6, szósta: 6, siódmy: 7, ósmy: 8,
    dziewiąty: 9, dziesiąty: 10,
  },

  units: {
    hour: ['godzina', 'godziny', 'godzinę', 'godzin', 'godz'],
    min: ['minuta', 'minuty', 'minutę', 'minut', 'min'],
    sec: ['sekunda', 'sekundy', 'sekundę', 'sekund', 'sek'],
  },

  fractions: {
    pół: 0.5, połowa: 0.5, połowę: 0.5, półtora: 1.5, półtorej: 1.5, ćwierć: 0.25,
  },

  homophones: {
    wylancz: 'wyłącz', wlancz: 'włącz', wyloncz: 'wyłącz',
    nastepny: 'następny', nastepnie: 'następnie', nastepnego: 'następnego',
    powturzyc: 'powtórz', powturzy: 'powtórz', powtorzy: 'powtórz',
    timera: 'timer', timerow: 'timer', timerach: 'timer',
    skladnik: 'składniki', skladniki: 'składniki', skladnikow: 'składników',
    temperaturę: 'temperatura', temparatura: 'temperatura', tempetatura: 'temperatura',
    minutnik: 'minutnik', minutniki: 'minutniki', timerze: 'timer', timerem: 'timer',
    zatrzymaj: 'zatrzymaj', anulój: 'anuluj', anulujc: 'anuluj',
    piekarnika: 'piekarnika', piekarniku: 'piekarniku', piekranika: 'piekarnika',
    ilosc: 'ilość', ile: 'ile', jescze: 'jeszcze', jesze: 'jeszcze',
  },

  phrases: {
    next: [
      'dalej', 'następny', 'następny krok', 'następnie', 'przejdź dalej',
      'idź dalej', 'kontynuuj', 'kontynuujcie', 'dalej proszę',
      'przechodzimy dalej', 'naprzód', 'do przodu', 'następny etap',
      'przejdź do następnego kroku', 'dalej dawaj', 'następny proszę',
    ],
    prev: [
      'wstecz', 'poprzedni', 'poprzedni krok', 'wróć', 'wróćcie', 'cofnij',
      'cofnij się', 'krok wstecz', 'jeden krok wstecz',
      'wróć do poprzedniego kroku', 'poprzedni etap', 'wracamy', 'do tyłu',
      'wróć jeden krok',
    ],
    first: [
      'pierwszy krok', 'od początku', 'na początek', 'zacznij od nowa',
      'zacznij od początku', 'restart', 'od nowa', 'wróć na początek',
      'pierwszy etap', 'zacznij jeszcze raz', 'od samego początku',
    ],
    last: [
      'ostatni krok', 'na koniec', 'do końca', 'przejdź na koniec',
      'ostatni etap', 'skocz na koniec', 'koniec przepisu', 'idź do końca',
      'przejdź do ostatniego kroku',
    ],
    goto: [
      'przejdź do kroku', 'idź do kroku', 'skocz do kroku', 'na krok',
      'do kroku', 'wróć do kroku', 'przeskocz do kroku', 'krok numer',
      'przejdź na krok', ['krok', 2.2], ['kroku', 2.2],
    ],
    repeat: [
      'powtórz', 'powtórz to', 'powtórz jeszcze raz', 'jeszcze raz',
      'powtórz ostatnie', 'nie dosłyszałem', 'nie dosłyszałam',
      'co powiedziałeś', 'jak to było', 'jeszcze raz proszę',
      'powtórz proszę', 'raz jeszcze',
    ],
    clarify: [
      'wyjaśnij', 'co masz na myśli', 'jak to zrobić', 'nie rozumiem',
      'wyjaśnij prościej', 'prościej', 'inaczej', 'co to znaczy',
      'wyjaśnij dokładniej', 'jak mam to zrobić', 'nie wiem jak to zrobić',
      'wytłumacz to',
    ],
    ingredients: [
      'czego potrzebuję', 'co potrzebuję', 'składniki', 'jakie składniki',
      'lista składników', 'przeczytaj składniki', 'wszystkie składniki',
      'co mi potrzeba', 'jakie produkty', 'produkty',
      'przeczytaj listę składników', 'co jest w tym kroku', 'nazwij składniki',
      'przeczytaj całą listę składników', 'cała lista składników',
    ],
    ingredient_qty: [
      'ile potrzeba', 'ile mam użyć', 'ile dać', 'jaka ilość', 'ile tego',
      'ile wziąć', 'ile powinienem użyć', 'ile składnika',
    ],
    timer_start: [
      'ustaw timer', 'ustaw minutnik', 'włącz timer', 'ustaw minutnik na',
      'timer na', 'minutnik na', 'nastaw minutnik', 'daj minutnik',
      'przypomnij za', 'start timer', 'włącz minutnik', ['minutnik', 2.2],
    ],
    timer_stop: [
      'zatrzymaj timer', 'wyłącz timer', 'anuluj timer', 'stop timer',
      'zatrzymaj minutnik', 'wyłącz minutnik', 'anuluj minutnik',
      'zatrzymaj wszystkie timery', 'wyłącz wszystkie timery',
      'anuluj wszystkie timery', 'zatrzymaj timery', 'wyłącz timery',
      ['stop', 1.7], 'zatrzymaj alarm',
    ],
    timer_status: [
      'ile czasu zostało', 'ile zostało', 'ile jeszcze', 'pozostały czas',
      'ile czasu na timerze', 'sprawdź timer', 'ile minut zostało',
      'ile czasu pozostało', 'czas na timerze',
    ],
    temperature: [
      'jaka temperatura', 'jaka temperatura w piekarniku', 'w jakiej temperaturze',
      'temperatura', 'temperatura piekarnika', 'jak gorąco', 'jaki stopień',
      'na jakim ogniu', 'ile stopni', 'jaki tryb', 'jaka temperatura piekarnika',
    ],
    duration: [
      'ile to zajmie', 'jak długo to trwa', 'ile się piecze', 'czas gotowania',
      'jak długo gotować', 'ile czasu to zajmie', 'jak długo to gotować',
      'ile minut gotować', 'jak długo piec',
    ],
    wait: [
      'poczekaj', 'chwilę', 'moment', 'sekundę', 'jeszcze nie', 'nie teraz',
      'nie idź dalej', 'wstrzymaj się', 'poczekaj chwilę', 'daj mi chwilę',
      'wstrzymaj na chwilę',
    ],
    sleep: [
      'przestań słuchać', 'wycisz się', 'cisz', 'bądź cicho', 'tryb snu',
      'wyłącz mikrofon', 'milcz', 'dosyć słuchania', 'wycisz mikrofon',
      'przestań nasłuchiwać',
    ],
    quit: [
      'zakończ gotowanie', 'koniec gotowania', 'wyjdź', 'wyjście',
      'skończyłem gotować', 'do widzenia', 'pa', 'wyłącz się',
      'zamknij przepis', 'przestań gotować', 'skończ gotowanie',
    ],
    thanks: [
      'dzięki', 'dziękuję', 'dziękuję bardzo', 'wielkie dzięki',
      'dzięki wielkie', 'doceniam', 'dziękuję za pomoc', 'dzięki za pomoc',
    ],
    greet: [
      'cześć', 'witaj', 'witajcie', 'dzień dobry', 'dobry wieczór', 'halo',
      'witam', 'cześć prepi', 'dzień dobry prepi',
    ],
    affirm: [
      'tak', 'jasne', 'zgadza się', 'dobrze', 'racja', 'oczywiście',
      'dokładnie', 'tak jest', 'pewnie', 'tak dokładnie', 'no tak',
    ],
    deny: [
      ['nie', 2.2], 'nieprawda', 'źle', 'błędnie', 'nie zgadzam się', 'wcale nie',
      'nie tak', 'absolutnie nie', 'nie zgadza się',
    ],
  },

  keywords: {
    next: [['dalej', 1.5], ['następny', 1.5], ['kontynuuj', 1.4]],
    prev: [['wstecz', 1.5], ['poprzedni', 1.5], ['wróć', 1.4], ['cofnij', 1.4]],
    repeat: [['powtórz', 1.5], ['jeszcze', 1.2]],
    clarify: [['wyjaśnij', 1.5], ['rozumiem', 1.2]],
    ingredients: [['składniki', 1.7], ['składników', 1.6], ['produkty', 1.4]],
    ingredient_qty: [['ile', 1.5], ['ilość', 1.4]],
    timer_start: [['timer', 1.4], ['minutnik', 1.4]],
    timer_stop: [['zatrzymaj', 1.5], ['anuluj', 1.4], ['wyłącz', 1.3]],
    timer_status: [['zostało', 1.5], ['pozostały', 1.3]],
    temperature: [['temperatura', 2.0], ['piekarnik', 1.4], ['piekarniku', 1.4], ['stopni', 1.3]],
    duration: [['gotowania', 1.4], ['zajmie', 1.3]],
    wait: [['poczekaj', 1.6], ['chwilę', 1.4], ['moment', 1.3]],
    sleep: [['cisz', 1.6], ['cicho', 1.5], ['milcz', 1.5]],
    quit: [['koniec', 1.4], ['wyjdź', 1.6]],
    thanks: [['dzięki', 1.6]],
    greet: [['cześć', 1.6], ['witaj', 1.6]],
    affirm: [['tak', 1.6], ['racja', 1.4], ['jasne', 1.4]],
    deny: [['nie', 1.6], ['nieprawda', 1.4]],
  },

  wordExtras: [
    'jak', 'co', 'jaka', 'jaki', 'jakie', 'gdzie', 'kiedy', 'kto', 'to', 'ten',
    'mi', 'mnie', 'na', 'do', 'dla', 'po',
    'przeczytaj', 'powiedz', 'pokaż', 'daj', 'ustaw', 'włącz', 'przejdź',
    'idź', 'gotować', 'gotowania', 'cały', 'całą', 'lista', 'numer',
    'minut', 'sekund', 'godzin', 'stopni', 'piekarniku', 'piekarnika',
    'jeszcze', 'raz', 'czas', 'kroku', 'kroka', 'wszystkie', 'się',
  ],

  protectedWords: ['nie', 'tak', 'stop', 'krok', 'jeden', 'dwa', 'trzy'],
};

export default pack;
