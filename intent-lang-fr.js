// intent-lang-fr.js - French (fr) language pack for intent-engine.
// Data only. The engine compiles this into Maps at pack load.
// Apostrophes are removed by the normalizer, so phrases keep the elided form
// ("l'étape" -> "letape") and the spaced variant is listed too.

export const pack = {
  code: 'fr',
  name: 'French',
  seg: 'space',
  fold: true,

  fillers: [
    'euh', 'heu', 'ben', 'bah', 'bon', 'alors', 'donc', 'genre', 'voila', 'voilà',
    'stp', 'svp', "s'il te plaît", "s'il vous plaît",
    'peux tu', 'pouvez vous', 'est ce que', 'tu peux', 'vous pouvez',
    'je veux que', 'j aimerais que', 'juste', 'un peu', 'hein', 'disons', 'bref',
    'ok', 'okay', 'preppy', 'dis donc', 'ecoute', 'écoute', 'er', 'hum', 'mh',
  ],

  wake: [
    'preppy', 'prepi', 'prépi', 'prepie', 'prépie', 'prepy', 'prépy',
    'prep i', 'prép i', 'prêt pi', 'peppy', 'preppy bot',
  ],
  wakeStart: ['prep', 'prêt'],

  negators: ['ne', 'pas', 'jamais', 'aucun', 'aucune'],

  connectors: ['et'],
  articles: ['le', 'la', 'les', 'un', 'une', 'des'],
  conjunctions: ['et', 'puis', 'aussi', 'ensuite'],

  allWords: ['tout', 'tous', 'toute', 'toutes', 'entier', 'entière', 'complet', 'complète'],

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

  stepWords: [
    'etape', 'etapes', 'étape', 'étapes', 'letape', 'letapes', 'instruction',
    'instructions', 'point',
  ],
  stepHomophones: ['etap'],
  gotoHomophones: { tres: 3, deux: 2 },

  numbers: {
    zero: 0, zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6,
    sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14,
    quinze: 15, seize: 16, vingt: 20, trente: 30, quarante: 40, cinquante: 50,
    soixante: 60, 'quatre vingt': 80, quatrevingt: 80, cent: 100,
  },

  ordinals: {
    premier: 1, premiere: 1, première: 1, second: 2, seconde: 2,
    deuxieme: 2, deuxième: 2, troisieme: 3, troisième: 3, quatrieme: 4, quatrième: 4,
    cinquieme: 5, cinquième: 5, sixieme: 6, sixième: 6, septieme: 7, septième: 7,
    huitieme: 8, huitième: 8, neuvieme: 9, neuvième: 9, dixieme: 10, dixième: 10,
    onzieme: 11, douzieme: 12,
  },

  units: {
    hour: ['heure', 'heures'],
    min: ['minute', 'minutes', 'min'],
    sec: ['seconde', 'secondes', 'sec'],
  },

  fractions: {
    demi: 0.5, demie: 0.5, demis: 0.5, quart: 0.25, quarts: 0.25,
  },

  homophones: {
    suivan: 'suivant', suvant: 'suivant', suivnat: 'suivant', suivent: 'suivant',
    precedant: 'precedent', precédent: 'precedent', precedent: 'precedent',
    repette: 'repete', repetez: 'repete', repettent: 'repete',
    minuteurs: 'minuteur', minutor: 'minuteur',
    temporisateur: 'temporisateur', temporiseur: 'temporisateur',
    ingrediens: 'ingredients', ingrediant: 'ingredient',
    temperatur: 'temperature', tempereture: 'temperature',
    cuison: 'cuisson',
    ancore: 'encore', arete: 'arrete', eteinds: 'eteins',
    exactment: 'exactement', desole: 'desole', carrante: 'quarante', kinze: 'quinze',
    combient: 'combien', combiem: 'combien',
    toujour: 'toujours', ja: 'deja', maintenent: 'maintenant',
    derivee: 'duree', dure: 'duree',
    dune: 'une', dail: 'ail', doignon: 'oignon', doignons: 'oignons',
    dhuile: 'huile', deau: 'eau', doeufs: 'oeufs', doeuf: 'oeuf', lail: 'ail',
    suivate: 'suivante', precedante: 'precedente', koi: 'quoi', prand: 'prend',
    fourr: 'four', encor: 'encore', troi: 'trois', set: 'sept', heur: 'heure',
    beur: 'beurre', detape: 'etape', fichier: 'fichier',
    letapes: 'letape', milles: 'mille', mercis: 'merci', expliques: 'explique',
    'œufs': 'oeufs', 'œuf': 'oeuf', 'dœufs': 'oeufs', 'dœuf': 'oeuf',
    'bœuf': 'boeuf', 'bœufs': 'boeufs',
  },

  phrases: {
    next: [
      'suivant', 'etape suivante', 'étape suivante', "l'étape suivante",
      'passe a la suite', 'passe à la suite', 'continue', 'continuer', 'poursuis',
      'avance', "avance d'une étape", 'avance d une etape', 'on continue', 'la suite',
      'prochaine etape', 'prochaine étape', "l'étape d'après",
      'vas y', 'en avant', 'on passe a la suite', 'etape d apres',
      'suivant etape', "passe à l'étape suivante", 'on passe a l etape suivante',
    ],
    prev: [
      'precedent', 'précédent', 'etape precedente', 'étape précédente',
      "l'étape précédente", 'reviens', 'retourne', 'recule',
      'retourne en arriere', 'en arriere', 'etape d avant', "reviens à l'étape précédente",
      'reviens a l etape precedente', 'une etape en arriere', 'retour', 'reviens en arriere',
      'revient en arriere', 'precedent etape', 'etape precedente',
    ],
    first: [
      'premiere etape', 'première étape', 'la premiere etape', 'depuis le debut',
      'recommence', 'recommencer', 'reprends au debut', 'au debut', 'debut de la recette',
      'reviens au debut', 'tout au debut', 'reinitialise', 'premier', 'depuis le départ',
      'reprends depuis le debut',
    ],
    last: [
      'derniere etape', 'dernière étape', 'la derniere etape', 'a la fin', 'à la fin',
      'va a la fin', 'fin de la recette', 'la fin', 'saute a la fin', 'termine les etapes',
      'derniere', 'la fin de la recette',
    ],
    goto: [
      "va à l'étape", 'aller a l etape', "passe à l'étape",
      "saute à l'étape", "rends-toi à l'étape", 'etape', 'va au numero',
      "va à l'étape numéro", "change d'étape", 'change etape', 'emmene moi a',
      'mets letape', 'passe a letape', 'saute a letape',
      'reviens a letape', 'rends toi a letape',
      ['etape', 1.6], ['letape', 1.6], ['emmène moi à', 2.2],
    ],
    repeat: [
      'repete', 'répète', 'repete ca', 'encore', 'une autre fois', 'de nouveau',
      'tu peux repeter', 'repeter', "qu'est-ce que tu as dit", 'pardon',
      'redis le', 'repete encore', "je n'ai pas entendu", 'une fois de plus',
      "je n'ai pas compris", 'tu repetes',
    ],
    clarify: [
      'explique', 'explique moi', 'explique ca', "qu'est-ce que tu veux dire",
      'tu veux dire quoi', 'comment je fais',
      'comment on fait', 'je ne comprends pas', 'je comprends pas', 'détaille',
      'en mots simples', 'plus simple', "c'est quoi", 'c est quoi',
      "explique l'étape", 'explique l etape', "je n'ai pas bien compris",
      "qu'est-ce que ça veut dire", 'je comprends pas ca',
    ],
    ingredients: [
      "qu'est-ce qu'il me faut", 'ingredients', 'ingrédients',
      'la liste des ingredients', 'lis les ingredients',
      'quels ingredients', 'de quoi j ai besoin', "de quoi j'ai besoin",
      "qu'est-ce que je mets", 'tous les ingredients',
      'lis la liste complete', 'lis toute la liste', 'ingredients de la recette',
      "qu'est-ce que ça contient", 'la liste complete', 'quels sont les ingredients',
      "qu'est-ce qu'il faut", 'quels ingredients pour cette etape',
      'les ingredients de cette etape', 'les ingredients pour cette etape',
    ],
    ingredient_qty: [
      'combien', 'combien de', 'quelle quantite', 'quelle quantité',
      'combien il en faut', 'combien j en mets', "combien j'en mets",
      'quelle quantite de', 'combien de grammes', 'combien de cuilleres',
      'combien de cuillères', 'il en faut combien', "combien d'", 'combien d',
    ],
    timer_start: [
      'lance le minuteur', 'mets un minuteur', 'mets le minuteur', 'minuteur de',
      'minuteur pour', 'demarre le minuteur', 'demarre un minuteur',
      'cree un minuteur', 'alarme pour', 'compte a rebours', ['minuteur', 2.2],
      'mets une alarme', 'lance un minuteur de', 'temporisateur',
      'mets un temporisateur', 'mettez un minuteur', 'lancez le minuteur',
      'demarrez le minuteur', 'mets un minuteur de', "minuteur d'une heure",
      "minuteur d'une minute", "minuteur d'une demi-heure",
    ],
    timer_stop: [
      'arrete le minuteur', 'stoppe le minuteur', 'coupe le minuteur',
      'annule le minuteur', 'annule tous les minuteurs', 'arrete tous les minuteurs',
      'eteins le minuteur', 'supprime le minuteur', 'arrete le chrono',
      'arrete l alarme', 'stoppe tous les minuteurs', ['arrete', 1.6], ['stop', 1.8],
      'coupe tous les minuteurs',
    ],
    timer_status: [
      'combien de temps il reste', 'combien de temps reste', 'il reste combien de temps',
      'temps restant', 'combien il reste', 'il reste combien', 'ou en est le minuteur',
      'le minuteur il reste combien', 'combien de temps encore',
      'il reste combien de minutes', 'combien de temps sur le minuteur',
    ],
    temperature: [
      'quelle temperature', 'a quelle temperature', 'temperature du four',
      'le four a quelle temperature', 'combien de degres', 'a combien le four',
      'quel feu', 'temperature', 'quelle temperature pour le four',
      'le four doit etre a combien', 'a quelle temperature le four',
    ],
    duration: [
      'combien de temps ca prend', 'ca prend combien de temps', 'temps de cuisson',
      'combien de temps ca cuit', 'ca dure combien de temps', 'duree totale',
      'combien de temps pour cette etape',       'temps total', 'combien de temps a cuire',
      "c'est combien de temps", 'combien de temps de cuisson',
    ],
    wait: [
      'attends', 'attends un instant', 'un instant', 'une seconde', 'deux secondes',
      'pas encore', 'ne continue pas', 'attends un peu', 'patiente', 'doucement',
      'tout doux', 'attends une minute', 'attends voir',
    ],
    sleep: [
      'arrete d ecouter', "arrête d'écouter", 'dors', 'mets toi en veille', 'silence',
      'tais toi', 'mode silencieux', 'coupe le micro', 'plus de micro', 'au repos',
      'chut', 'arrete le micro',
    ],
    quit: [
      'arrete la recette', 'quitte', 'quitter', 'j ai fini de cuisiner',
      "j'ai fini de cuisiner", "j'ai terminé", "j'ai fini", 'termine la recette',
      'ferme la recette', 'coupe', 'au revoir',
      'sors de la recette', 'on arrete la recette',
    ],
    thanks: [
      'merci', 'merci beaucoup', 'merci pour tout', 'mille mercis', 'je te remercie',
      'je vous remercie', "c'est gentil", 'merci bien',
      'merci mille fois', 'merci beaucoup a toi', 'mille merci', 'merci a toi',
    ],
    greet: [
      'bonjour', 'salut', 'bonsoir', 'coucou', 'hello', 'bonjour preppy',
      'salut preppy', 'bonjour tout le monde', 'bonne journee', 'hello preppy',
    ],
    affirm: [
      'oui', 'ouais', 'exact', 'exactement', 'd accord', "d'accord", 'daccord',
      'bien sur', "c'est ça", 'c est ca', 'correct', 'absolument', 'tout a fait',
      'oui oui', 'carrement', 'c est exact',
    ],
    deny: [
      ['non', 2.4], 'pas du tout', 'non merci', 'faux', 'incorrect', 'pas vraiment',
      'negatif', 'du tout', 'non non', 'aucunement', "c'est faux",
    ],
  },

  keywords: {
    next: [['suivant', 1.5], ['suivante', 1.4], ['continue', 1.4], ['avance', 1.4]],
    prev: [['precedent', 1.5], ['reviens', 1.4], ['retourne', 1.4], ['arriere', 1.4]],
    repeat: [['repete', 1.5], ['encore', 1.3], ['repeter', 1.4]],
    clarify: [['explique', 1.5], ['comprends', 1.2]],
    ingredients: [['ingredients', 1.7], ['ingredient', 1.3]],
    ingredient_qty: [['combien', 1.5], ['quantite', 1.4]],
    timer_start: [['minuteur', 1.4], ['alarme', 1.2], ['temporisateur', 1.3]],
    timer_stop: [['annule', 1.4], ['stoppe', 1.4], ['arrete', 1.2]],
    timer_status: [['restant', 1.4], ['reste', 1.2]],
    temperature: [['temperature', 2.0], ['four', 1.0], ['degres', 1.3]],
    duration: [['duree', 1.4], ['cuisson', 1.3]],
    wait: [['attends', 1.5], ['instant', 1.2]],
    sleep: [['silence', 1.5], ['dors', 1.4]],
    quit: [['quitte', 1.4], ['quitter', 1.4], ['fin', 1.2]],
    thanks: [['merci', 1.6]],
    greet: [['bonjour', 1.5], ['salut', 1.4], ['bonsoir', 1.4]],
    affirm: [['oui', 1.5], ['ouais', 1.4], ['exact', 1.3]],
    deny: [['non', 1.4], ['faux', 1.4]],
  },

  wordExtras: [
    'que', 'quoi', 'comment', 'combien', 'quel', 'quelle', 'quels', 'quelles',
    'est', 'sont', 'il', 'elle', 'on', 'nous', 'vous', 'je', 'tu', 'me', 'moi',
    'toi', 'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'et',
    'ou', 'pour', 'par', 'avec', 'sans', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes',
    'dans', 'sur', 'a', 'en', 'y', 'ca', 'ce', 'cette', 'etape', 'mets', 'mettre',
    'lance', 'lancer', 'demarre', 'demarrer', 'dis', 'dire', 'lis', 'lire',
    'donne', 'dis moi', 'faut', 'veux', 'peux', 'peut', 'fais', 'faire', 'recette',
    'liste', 'temps', 'minutes', 'secondes', 'heures', 'encore', 'reste',
    'four', 'temperature', 'cuisson', 'duree', 'tout', 'tous',
  ],

  protectedWords: ['non', 'pas', 'ne', 'deux', 'trois', 'etape'],
};

export default pack;
