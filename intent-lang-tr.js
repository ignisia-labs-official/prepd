// intent-lang-tr.js - Turkish pack for intent-engine.
// Data only. Turkish is agglutinative: phrases carry the case suffixes people
// actually say ("adıma geç", "zamanlayıcıyı durdur"), not just dictionary stems.

export const pack = {
  code: 'tr',
  name: 'Türkçe',
  seg: 'space',
  fold: true,

  fillers: [
    'ee', 'eh', 'ıı', 'hmm', 'mmm', 'yani', 'lütfen', 'acaba', 'şey', 'şimdi',
    'biraz', 'sadece', 'işte', 'tamam mı', 'bana', 'beni', 'bir zahmet',
    'rica ederim', 'lütfen bana', 'haydi', 'hadi', 'efendim', 'um', 'hey', 'okey',
    'okay', 'ok', 'so', 'er', 'ya',
  ],

  wake: [
    'preppy', 'prepi', 'preppie', 'peppy', 'prep', 'pireppi', 'prep bi',
    'preppi', 'prepy', 'pripi',
  ],
  wakeStart: [],

  negators: ['değil', 'yapma', 'etme', 'sakın', 'durma', 'istemiyorum'],

  connectors: ['ve'],
  articles: [],
  conjunctions: ['ve', 'sonra'],

  allWords: ['hepsi', 'tüm', 'tümü', 'tamamı', 'bütün', 'hepsini'],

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

  stepWords: ['adım', 'adıma', 'adımı', 'adımda', 'adımdan', 'basamak', 'numara'],
  stepHomophones: ['adem', 'adim'],
  gotoHomophones: { dört: 4, dort: 4 },

  numbers: {
    'sıfır': 0, 'bir': 1, 'iki': 2, 'üç': 3, 'dört': 4, 'beş': 5, 'altı': 6,
    'yedi': 7, 'sekiz': 8, 'dokuz': 9, 'on': 10,
    'on bir': 11, 'on iki': 12, 'on üç': 13, 'on dört': 14, 'on beş': 15,
    'on altı': 16, 'on yedi': 17, 'on sekiz': 18, 'on dokuz': 19,
    'yirmi': 20, 'otuz': 30, 'kırk': 40, 'elli': 50, 'altmış': 60,
    'yetmiş': 70, 'seksen': 80, 'doksan': 90,
    'buçuk': 0.5,
  },

  ordinals: {
    'birinci': 1, 'ikinci': 2, 'üçüncü': 3, 'dördüncü': 4, 'beşinci': 5,
    'altıncı': 6, 'yedinci': 7, 'sekizinci': 8, 'dokuzuncu': 9, 'onuncu': 10,
    '1': 1, '2': 2, '3': 3, '4': 4, '5': 5,
  },

  units: {
    hour: ['saat'],
    min: ['dakika', 'dk'],
    sec: ['saniye', 'sn'],
  },

  fractions: {
    'yarım': 0.5, 'çeyrek': 0.25, 'çeyrek saat': 0.25,
  },

  // how Turkish speech-to-text actually misspells these: dotted/dotless i, s for ş,
  // c for ç, and dropped suffixes. One-way maps only; identity maps do nothing.
  homophones: {
    'zamanlayici': 'zamanlayıcı', 'zamanlayiciyi': 'zamanlayıcı',
    'zamanlayicisi': 'zamanlayıcı', 'zamanlayıcıyı': 'zamanlayıcı',
    'sicaklik': 'sıcaklık', 'sıcaklik': 'sıcaklık', 'sicaklık': 'sıcaklık',
    'sicakligi': 'sıcaklığı', 'firin': 'fırın', 'fırını': 'fırın',
    'dakka': 'dakika', 'saniya': 'saniye', 'malzemeleri': 'malzemeler',
    'tesekkurler': 'teşekkürler', 'tesekkur': 'teşekkür',
    'efet': 'evet', 'hayir': 'hayır', 'adim': 'adım', 'adem': 'adım',
    'kac': 'kaç', 'nacar': 'kadar', 'kadder': 'kadar', 'tekrarla': 'tekrar',
    'durak': 'durdur',
    'basdan': 'baştan', 'bastan': 'baştan', 'basla': 'başla',
    'baslangica': 'başlangıca', 'anlamadim': 'anlamadım', 'cik': 'çık',
    'besinci': 'beşinci', 'adima': 'adıma', 'gec': 'geç', 'dorduncu': 'dördüncü',
    'tamen': 'tamam', 'merhabalar': 'merhaba', 'gunaydin': 'günaydın',
    'aksamlar': 'akşamlar',
  },

  phrases: {
    next: [
      'sonraki adım', 'sonraki adıma geç', 'bir sonraki adım', 'sonraki',
      'devam', 'devam et', 'devam edelim', 'ileri', 'ilerle', 'ileri git',
      'sıradaki', 'sıradaki adım', 'sonraki adıma', 'devam edin', 'sonraki adıma ilerle',
      'sıradaki adıma geç', 'öteki adım',
    ],
    prev: [
      'önceki adım', 'önceki adıma dön', 'bir önceki adım', 'önceki',
      'geri', 'geri git', 'geri dön', 'geri al', 'geri dönelim', 'önceki adıma geç',
      'geriye dön', 'bir adım geri', 'önceki adıma', 'geri gel',
    ],
    first: [
      'ilk adım', 'ilk adıma dön', 'baştan başla', 'baştan', 'en baştan',
      'başa dön', 'ilk adıma', 'sıfırdan başla', 'yeniden başla', 'en başa dön',
      'başlangıca dön', 'ilk adıma geç', 'baştan başlayalım',
    ],
    last: [
      'son adım', 'sonuncu adım', 'son adıma git', 'sona git', 'en sona',
      'sona', 'son adıma geç', 'en son adım', 'sona dön', 'son adıma',
    ],
    goto: [
      'adıma git', 'adıma geç', 'adıma dön', 'şu adıma', 'numaralı adım',
      ['adım', 1.7], ['geç', 1.5], 'adıma', 'basamağa git',
    ],
    repeat: [
      'tekrar et', 'tekrar', 'tekrar söyle', 'bir daha söyle', 'bir daha',
      'yine söyle', 'ne dedin', 'tekrar eder misin', 'yinele', 'tekrar oku',
      'bir daha söyler misin', 'tekrar anlat', 'yine tekrar et', 'duyamadım',
    ],
    clarify: [
      'ne demek istedin', 'açıkla', 'açıklar mısın', 'nasıl yapıyorum',
      'anlamadım', 'anlamıyorum', 'basitçe anlat', 'bunu açıkla',
      'ne yapmam gerekiyor', 'detaylı anlat', 'nasıl yapacağım', 'bunu anlat',
      'adımı açıkla', 'daha basit anlat',
    ],
    ingredients: [
      'ne lazım', 'malzemeler', 'malzeme', 'hangi malzemeler', 'malzemeleri oku',
      'bu adımda ne lazım', 'tüm malzemeler', 'malzeme listesi', 'neler gerekli',
      'malzemeleri say', 'ne gerekli', 'malzemeleri söyle', 'hepsi ne',
      'bu adımın malzemeleri', 'malzemeleri listele', 'tamamı ne',
      'malzemelerin hepsi', 'hepsini oku',
    ],
    ingredient_qty: [
      'ne kadar', 'kaç tane', 'ne kadar koyayım', 'kaç tane koyayım',
      'miktarı ne', 'ne kadar lazım', 'ne kadar kullanayım', 'kaç tane gerekiyor',
      'ne kadar ekleyeyim', 'miktarı nedir',
    ],
    timer_start: [
      'zamanlayıcı başlat', 'zamanlayıcı kur', 'zamanlayıcıyı başlat',
      'zamanlayıcıyı kur', 'sayaç başlat', 'alarm kur', 'süre başlat',
      'zamanlayıcı', 'zamanlayıcı çalıştır', 'geri sayım başlat',
      'beş dakika', 'on dakika', 'süre tut', 'zamanlayıcıyı çalıştır',
      'zamanlayıcı aç',
    ],
    timer_stop: [
      'zamanlayıcıyı durdur', 'zamanlayıcıyı iptal et', 'alarmı durdur',
      'tüm zamanlayıcıları durdur', 'sayacı durdur', 'zamanlayıcıyı kapat',
      'alarmı kapat', 'zamanlayıcıyı sil', 'tüm alarmları iptal et',
      'zamanlayıcıları durdur', 'sayacı iptal et', ['durdur', 1.7],
      'zamanlayıcıyı iptal', 'alarmı iptal et',
    ],
    timer_status: [
      'ne kadar kaldı', 'ne kadar zaman kaldı', 'süre ne kadar kaldı',
      'kaç dakika kaldı', 'zamanlayıcı ne durumda', 'kalan süre',
      'zamanlayıcıda ne kadar kaldı', 'ne kadar süre kaldı', 'kalan zaman',
      'sayaçta ne kadar kaldı', 'daha ne kadar',
    ],
    temperature: [
      'hangi sıcaklık', 'sıcaklık ne', 'kaç derece', 'fırın sıcaklığı',
      'sıcaklık', 'ne kadar sıcak', 'hangi ayar', 'derece kaç',
      'fırın kaç derece', 'sıcaklık kaç olmalı', 'fırını kaç dereceye ayarlayayım',
      'hangi ısı',
    ],
    duration: [
      'ne kadar sürer', 'ne kadar sürecek', 'pişirme süresi', 'toplam süre',
      'ne kadar pişireyim', 'bu adım ne kadar sürer', 'kaç dakika sürer',
      'ne kadar sürüyor', 'süresi ne', 'ne kadar kaynatayım', 'bu ne kadar sürer',
    ],
    wait: [
      'bekle', 'bir saniye', ['bir dakika', 1.8], 'henüz değil', 'acele etme',
      'biraz bekle', 'hemen değil', 'sabret', 'durmadan devam etme',
      'devam etme', 'bekle biraz', 'bir saniye bekle', 'biraz daha bekle',
      'bekler misin', 'biraz bekler misin',
    ],
    sleep: [
      'dinlemeyi bırak', 'uyu', 'sessize al', 'sessiz ol', 'sus', 'mikrofonu kapat',
      'uyku modu', 'dinleme bitti', 'sesini kapat', 'dinlemeyi durdur',
      'konuşmayı bırak',
    ],
    quit: [
      'yemek yapmayı bırak', 'çık', 'çıkış', 'bitirdim', 'yemek bitti',
      'kapat', 'bitir', 'yemek yapmayı bitir', 'tamam bitti', 'bırak',
      'tarifi kapat', 'yemek işi bitti', 'ben bitirdim',
    ],
    thanks: [
      'teşekkürler', 'teşekkür ederim', 'sağ ol', 'sağol', 'çok teşekkürler',
      'eyvallah', 'teşekkür ederim çok', 'çok sağ ol', 'teşekkürler dostum',
      'eline sağlık', 'çok teşekkür ederim', 'çok sağol', 'çok sağolun',
    ],
    greet: [
      'merhaba', 'selam', 'günaydın', 'iyi akşamlar', 'iyi günler',
      'merhaba preppy', 'selam preppy', 'günaydın preppy', 'merhabalar',
      'selamlar',
    ],
    affirm: [
      'evet', 'tamam', 'olur', 'doğru', 'kesinlikle', 'tabii', 'tabii ki',
      'aynen', 'evet doğru', 'peki', 'evet tamam', 'tabi', 'oldu',
    ],
    deny: [
      'hayır', 'yok', 'olmaz', 'yanlış', 'hiç', 'hayır değil', 'istemiyorum',
      'hayır teşekkürler', 'olmaz hayır', 'hayır istemiyorum', 'yanlış anladın',
    ],
  },

  keywords: {
    next: [['sonraki', 1.5], ['devam', 1.5], ['ileri', 1.4]],
    prev: [['geri', 1.5], ['önceki', 1.5]],
    repeat: [['tekrar', 1.5], ['yine', 1.4]],
    clarify: [['açıkla', 1.5], ['anlamadım', 1.5]],
    ingredients: [['malzeme', 1.7], ['malzemeler', 1.7], ['lazım', 1.3]],
    ingredient_qty: [['kadar', 1.4], ['kaç', 1.4], ['miktarı', 1.5]],
    timer_start: [['zamanlayıcı', 1.5], ['alarm', 1.4]],
    timer_stop: [['durdur', 1.5], ['iptal', 1.4]],
    timer_status: [['kaldı', 1.5], ['kalan', 1.4]],
    temperature: [['sıcaklık', 2.0], ['derece', 1.6], ['fırın', 1.3]],
    duration: [['sürer', 1.4], ['süresi', 1.4]],
    wait: [['bekle', 1.5], ['saniye', 1.2]],
    sleep: [['sessiz', 1.5], ['uyu', 1.5]],
    quit: [['bitir', 1.5], ['bitti', 1.5]],
    thanks: [['teşekkürler', 1.6], ['sağol', 1.6]],
    greet: [['merhaba', 1.6], ['selam', 1.6]],
    affirm: [['evet', 1.6], ['tamam', 1.5], ['olur', 1.4]],
    deny: [['hayır', 1.6], ['olmaz', 1.5]],
  },

  wordExtras: [
    'ne', 'nasıl', 'hangi', 'kaç', 'bu', 'şu', 'o', 'bir', 've', 'için',
    'ile', 'mi', 'mı', 'mu', 'mü', 'misin', 'mısın', 'eder', 'misiniz',
    'adım', 'adımı', 'adımın', 'adımda', 'lütfen', 'bana', 'şunu', 'bunu',
    'oku', 'söyle', 'göster', 'ver', 'aç', 'kapat', 'başlat', 'durdur',
    'zamanlayıcı', 'zamanlayıcıyı', 'alarm', 'alarmı', 'süre', 'saat',
    'dakika', 'saniye', 'kadar', 'gerekli', 'lazım', 'koyayım', 'ekleyeyim',
    'yapıyorum', 'yapacağım', 'olmalı', 'ayarlayayım', 'pişireyim',
  ],

  protectedWords: ['hayır', 'yok', 'değil', 'evet', 'adım', 'bir', 'on'],
};

export default pack;
