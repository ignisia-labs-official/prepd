// intent-lang-es.js - Spanish (es) language pack for intent-engine.
// Data only. The engine compiles this into Maps at pack load.

export const pack = {
  code: 'es',
  name: 'Spanish',
  seg: 'space',
  fold: true,

  fillers: [
    'eh', 'ehh', 'em', 'hmm', 'mmm', 'mm', 'well', 'bueno', 'pues',
    'o sea', 'es que', 'verdad', 'por favor', 'porfa', 'porfavor', 'por favors',
    'oye', 'oiga', 'ok', 'okey', 'okay', 'entonces', 'ahora', 'solo', 'sólo',
    'un poco', 'preppy', 'puedes', 'podrías', 'podrias', 'me puedes', 'me podrías',
    'quiero que', 'me gustaría que', 'a ver', 'mira', 'escucha', 'perdona', 'disculpa',
  ],

  // wake name and how Spanish STT usually mangles it
  wake: [
    'preppy', 'prepi', 'prép i', 'prep i', 'prepí', 'pepy', 'prepy', 'preppie',
    'prep e', 'prepe', 'prêt pi', 'prepi bot',
  ],
  wakeStart: ['prep', 'prêt'],

  negators: ['nunca', 'jamás', 'jamas', 'tampoco', 'ningún', 'ningun'],

  connectors: ['y'],
  articles: ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo'],
  conjunctions: ['y', 'luego', 'también', 'tambien', 'además', 'ademas'],

  allWords: ['todo', 'todos', 'toda', 'todas', 'entero', 'entera', 'completo', 'completa'],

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

  stepWords: ['paso', 'pasos', 'etapa', 'etapas', 'instrucción', 'instruccion', 'instrucciones'],
  stepHomophones: ['pazo'],
  gotoHomophones: { para: 4, dos: 2 },

  numbers: {
    cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
    ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
    dieciséis: 16, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
    veinte: 20, veintiuno: 21, veintiún: 21, veintiun: 21, veintidós: 22, veintidos: 22,
    veintitrés: 23, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiséis: 26,
    veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
    treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80,
    noventa: 90,
  },

  ordinals: {
    primero: 1, primer: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, tercer: 3,
    tercera: 3, cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6,
    séptimo: 7, septimo: 7, séptima: 7, octavo: 8, octava: 8, noveno: 9, novena: 9,
    décimo: 10, decimo: 10, décima: 10, undécimo: 11, duodécimo: 12,
  },

  units: {
    hour: ['hora', 'horas'],
    min: ['minuto', 'minutos', 'min'],
    sec: ['segundo', 'segundos', 'seg'],
  },

  fractions: {
    medio: 0.5, media: 0.5, 'y medio': 0.5, cuarto: 0.25, cuarta: 0.25,
  },

  homophones: {
    siguente: 'siguiente', siguinte: 'siguiente', sigiente: 'siguiente',
    siguienre: 'siguiente', proximo: 'próximo', procsimo: 'próximo',
    anterir: 'anterior', anteriore: 'anterior', previo: 'anterior',
    repiteme: 'repite', repitemelo: 'repítelo', repitel: 'repítelo',
    temporisador: 'temporizador', temporizadol: 'temporizador',
    temporizadorr: 'temporizador', temporizadors: 'temporizador',
    temporisadors: 'temporizador', timmer: 'temporizador',
    segudos: 'segundos',
    ora: 'hora', oras: 'horas', orita: 'hora',
    ingrdientes: 'ingredientes', ingredents: 'ingredientes',
    ingedientes: 'ingredientes', ingrecientes: 'ingredientes',
    ingrediante: 'ingrediente',
    tempertura: 'temperatura', temperattura: 'temperatura', temperaura: 'temperatura',
    orno: 'horno', harno: 'horno',
    nesesito: 'necesito', necescito: 'necesito', nesesita: 'necesita',
    esperra: 'espera', espere: 'espera',
    sielencio: 'silencio', silensio: 'silencio', sielensio: 'silencio',
    deten: 'detén', detiene: 'detén', cansela: 'cancela',
    desir: 'decir', desirte: 'decirte',
    ves: 'vez', veses: 'veces', otraves: 'otra vez',
    todabia: 'todavía', llea: 'lleva', llevas: 'lleva',
    reseta: 'receta', resetas: 'recetas', prinsipio: 'principio',
    grasia: 'gracias', grasias: 'gracias',
    ola: 'hola', olas: 'hola', buens: 'buenas', buena: 'buenas',
    finals: 'final', finales: 'final', entiendos: 'entiendo',
    escuchars: 'escuchar', favors: 'favor', pazo: 'paso',
  },

  phrases: {
    next: [
      'siguiente', 'siguiente paso', 'el siguiente paso', 'paso siguiente',
      'pasamos al siguiente', 'vamos al siguiente', 'continúa', 'continua',
      'continúa por favor', 'adelante', 'sigue',
      'avanza', 'pasa al siguiente', 'vamos al siguiente', 'próximo paso',
      'vale siguiente', 'sí siguiente',
      'lo siguiente', 'seguimos', 'sigue adelante', 'pasa adelante',
      'avanza al siguiente paso', 'vamos al siguiente paso', 'sigamos',
    ],
    prev: [
      'atrás', 'vuelve', 'vuelve atrás', 'regresa', 'retrocede', 'paso anterior',
      'el paso anterior', 'anterior', 'volver', 'vuelve al paso anterior',
      'regresa al paso anterior', 'para atrás', 'un paso atrás', 'deshaz el paso',
      'vuelve una vez', 'retrocede un paso', 'vuelve para atrás',
    ],
    first: [
      'primer paso', 'el primer paso', 'desde el principio', 'vuelve al principio',
      'empezar de nuevo', 'empieza de nuevo', 'reiniciar', 'reinicia la receta',
      'desde el inicio', 'al principio', 'comienza otra vez', 'vuelve al inicio',
      'desde cero', 'primer', 'empieza desde el principio',
    ],
    last: [
      'último paso', 'el último paso', 'al final', 've al final', 'el final',
      'final de la receta', 'salta al final', 'el último', 'último',
      'termina los pasos', 've al último paso',
    ],
    goto: [
      've al paso', 'ir al paso', 'vamos al paso', 'salta al paso',
      'salta hasta el paso', 'pasa al paso', 've al paso número', 'paso',
      've al número', 'llévame al paso', 'cambia al paso', 'al paso',
      'vuelve al paso', 'vamos al paso número',
      ['paso', 1.6], ['llévame a', 2.2],
    ],
    repeat: [
      'repite', 'repítelo', 'repite eso', 'otra vez', 'de nuevo', 'otra vez por favor',
      'cómo dijiste', 'perdón', 'dilo otra vez', 'repetir', 'puedes repetir',
      'no te escuché', 'repíteme eso', 'una vez más', 'cómo', 'repite el paso',
    ],
    clarify: [
      'explica', 'explícame', 'explica eso', 'qué quieres decir', 'qué significa',
      'cómo lo hago', 'cómo hago eso', 'no entiendo', 'no lo entiendo', 'desglósalo',
      'en palabras simples', 'más simple', 'qué hago', 'explícame el paso',
      'no comprendo', 'cómo se hace', 'detállalo', 'qué debo hacer',
    ],
    ingredients: [
      'qué necesito', 'qué ingredientes', 'ingredientes', 'lista de ingredientes',
      'lee los ingredientes', 'qué ingredientes necesito', 'qué lleva',
      'dime los ingredientes', 'cuáles son los ingredientes', 'todos los ingredientes',
      'la lista completa', 'lee la lista de ingredientes', 'qué más necesito',
      'qué ingredientes lleva', 'todos los ingredientes de la receta',
      'qué ingredientes tiene', 'dime la lista completa',
      'qué ingredientes para este paso', 'qué ingredientes para el paso',
      'qué ingredientes necesito para este paso', 'qué lleva este paso',
      'qué ingredientes lleva este paso',
    ],
    ingredient_qty: [
      'cuánto', 'cuánta', 'cuántos', 'cuántas', 'qué cantidad', 'cuánto de',
      'cuánto necesito', 'cuántos necesito', 'cuánta cantidad', 'cuánto le pongo',
      'qué cantidad de', 'cuánto se pone',
    ],
    timer_start: [
      'pon un temporizador', 'pon el temporizador', 'ponme un temporizador',
      'inicia el temporizador', 'inicia un temporizador', 'temporizador de',
      'temporizador para', 'crea un temporizador', 'alarma para', 'cuenta atrás de',
      'empieza el temporizador', 'pon una alarma', ['temporizador', 2.2],
      'programa un temporizador', 'pon el temporizador para', 'ponga un temporizador',
      'inicie el temporizador', 'ponga el temporizador', 'ponme una alarma',
    ],
    timer_stop: [
      'para el temporizador', 'detén el temporizador', 'deten el temporizador',
      'cancela el temporizador', 'apaga el temporizador', 'para todos los temporizadores',
      'cancela todos los temporizadores', 'para el cronómetro', 'quita el temporizador',
      'detén todos los temporizadores', 'detenlo', 'cancela', ['para', 1.6],
      'apaga la alarma', 'para la alarma',
    ],
    timer_status: [
      'cuánto tiempo queda', 'cuánto queda', 'cuánto tiempo falta', 'tiempo restante',
      'qué tiempo queda', 'cuánto falta para el temporizador', 'cómo va el temporizador',
      'cuánto tiempo le queda', 'cuánto tiempo queda en el temporizador',
      'cuánto tiempo tengo', 'qué tiempo le queda',
    ],
    temperature: [
      'a qué temperatura', 'qué temperatura', 'temperatura del horno', 'cómo de caliente',
      'qué calor', 'a cuánto el horno', 'qué temperatura pongo', 'cuánto calor',
      'temperatura', 'qué temperatura debe estar el horno', 'a qué temperatura el horno',
      'qué temperatura tiene el horno', 'cuántos grados',
    ],
    duration: [
      'cuánto tarda', 'cuánto tiempo tarda', 'cuánto tiempo se tarda', 'tiempo de cocción',
      'cuánto tiempo lleva', 'cuánto dura', 'cuánto tiempo necesito', 'cuánto tarda el paso',
      'tiempo total', 'cuánto tiempo hay que cocinar', 'cuánto tiempo está',
      'cuánto tiempo lo dejo', 'cuánto tiempo de horno',
    ],
    wait: [
      'espera', 'espera un momento', 'un momento', 'un segundo', 'dame un segundo',
      'dame un momento', 'todavía no', 'aún no', 'no sigas', 'no continúes',
      'espera un poco', 'aguanta', 'para un momento', 'calma', 'despacio',
      'espera un segundo', 'todavía no sigas',
    ],
    sleep: [
      'deja de escuchar', 'duerme', 'silencio', 'cállate', 'modo silencio', 'apágate',
      'deja de oír', 'no escuches', 'a dormir', 'duérmete', 'modo reposo',
      'apaga el micrófono', 'no me escuches',
    ],
    quit: [
      'termina la receta', 'salir', 'sal', 'he terminado de cocinar', 'ya terminé',
      'terminé', 'para de cocinar', 'fin de la receta', 'cierra la receta',
      'apágalo', 'acabamos', 'he acabado', 'termina de cocinar', 'adiós',
      'ya está, hemos terminado', 'sal de la receta',
    ],
    thanks: [
      'gracias', 'muchas gracias', 'gracias por todo', 'te lo agradezco',
      'mil gracias', 'gracias mil', 'muy amable', 'gracias por tu ayuda',
      'muchísimas gracias', 'te agradezco',
    ],
    greet: [
      'hola', 'buenos días', 'buenas tardes', 'buenas noches', 'qué tal',
      'hola qué tal', 'buenas', 'saludos', 'hola preppy', 'buenas buenas',
    ],
    affirm: [
      'sí', 'si', 'vale', 'claro', 'correcto', 'de acuerdo', 'exacto',
      'por supuesto', 'así es', 'perfecto', 'efectivamente', 'sí claro',
      'eso es', 'sí señor',
    ],
    deny: [
      ['no', 2.2], 'para nada', 'negativo', 'incorrecto', 'no gracias', 'no es correcto',
      'nada de eso', 'no quiero', 'claro que no', 'no hace falta',
      'no señor', 'no es eso',
    ],
  },

  keywords: {
    next: [['siguiente', 1.5], ['sigue', 1.4], ['adelante', 1.4], ['continua', 1.4]],
    prev: [['atrás', 1.5], ['atras', 1.5], ['vuelve', 1.4], ['anterior', 1.5]],
    repeat: [['repite', 1.5], ['otra', 1.2], ['repetir', 1.4]],
    clarify: [['explica', 1.5], ['entiendo', 1.2]],
    ingredients: [['ingredientes', 1.7], ['ingrediente', 1.3]],
    ingredient_qty: [['cuánto', 1.4], ['cuanto', 1.4], ['cuántos', 1.4], ['cuantos', 1.4]],
    timer_start: [['temporizador', 1.4], ['alarma', 1.2]],
    timer_stop: [['cancela', 1.4], ['detén', 1.4]],
    timer_status: [['restante', 1.4], ['queda', 1.2]],
    temperature: [['temperatura', 2.0], ['horno', 1.0], ['caliente', 1.2]],
    duration: [['tarda', 1.4], ['duración', 1.4], ['duracion', 1.4]],
    wait: [['espera', 1.5], ['momento', 1.2]],
    sleep: [['silencio', 1.5], ['duerme', 1.4]],
    quit: [['salir', 1.4], ['termina', 1.3], ['adiós', 1.3]],
    thanks: [['gracias', 1.6]],
    greet: [['hola', 1.5], ['buenas', 1.2]],
    affirm: [['sí', 1.4], ['si', 1.2], ['vale', 1.4], ['claro', 1.3]],
    deny: [['no', 1.2], ['negativo', 1.3]],
  },

  wordExtras: [
    'qué', 'que', 'cómo', 'como', 'cuánto', 'cuanto', 'cuál', 'cual', 'dónde',
    'es', 'son', 'está', 'estan', 'están', 'hay', 'de', 'del', 'el', 'la', 'los',
    'las', 'un', 'una', 'y', 'o', 'para', 'por', 'con', 'sin', 'mi', 'me', 'te',
    'se', 'lo', 'le', 'en', 'a', 'al', 'paso', 'pon', 'poner', 'iniciar', 'empezar',
    'decir', 'leer', 'dame', 'dime', 'tengo', 'necesito', 'quiero', 'puedes',
    'puede', 'hacer', 'hago', 'eso', 'esto', 'tiempo', 'minutos', 'segundos',
    'horas', 'temperatura', 'horno', 'receta', 'lista', 'todo', 'todos', 'ya',
    'está', 'bien', 'más', 'mas', 'falta', 'queda', 'tarda', 'dura',
  ],

  protectedWords: ['no', 'nunca', 'si', 'sí', 'para', 'paso', 'dos', 'tres'],
};

export default pack;
