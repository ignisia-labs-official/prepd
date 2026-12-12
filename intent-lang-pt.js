// intent-lang-pt.js - Portuguese language pack for intent-engine.
// Data only. The engine compiles this into Maps/Sets once, at pack load.
// Both Brazilian and European usage are covered (voce/tu, timers/contagem).

export const pack = {
  code: 'pt',
  name: 'Portuguese',
  seg: 'space',
  fold: true,

  fillers: [
    'uh', 'ah', 'oh', 'hmm', 'hum', 'então', 'entao', 'bem', 'tipo', 'né', 'ne',
    'ok', 'okay', 'por favor', 'por gentileza', 'faz favor', 'favor', 'você pode',
    'voce pode', 'pode por favor', 'eu quero', 'eu queria', 'gostaria',
    'agora', 'então tá', 'entaota', 'apenas', 'basicamente', 'na verdade',
    'ei', 'hey', 'er', 'olha', 'olhe', 'preppy', 'prepi', 'querida', 'amor',
  ],

  wake: [
    'preppy', 'prepi', 'preppie', 'prepi i', 'peppy', 'prep i', 'prep e',
    'prepii', 'prepy', 'prep', 'preppy bot',
  ],
  wakeStart: ['pronto', 'prep'],

  negators: ['não', 'nao', 'nunca', 'nem'],

  connectors: ['e'],
  articles: ['o', 'a', 'os', 'as'],
  conjunctions: ['e', 'depois', 'também', 'tambem'],

  allWords: ['todos', 'todas', 'tudo', 'inteiro', 'inteira', 'completo', 'completa', 'ambos'],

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

  stepWords: ['passo', 'passos', 'etapa', 'etapas', 'instrução', 'instrucao', 'instruções', 'instrucoes', 'parte'],
  stepHomophones: ['passa', 'paso'],
  gotoHomophones: { por: 4, pra: 2 },

  numbers: {
    zero: 0, um: 1, uma: 1, dois: 2, duas: 2, três: 3, tres: 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
    catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezassete: 17, dezessete: 17,
    dezoito: 18, dezenove: 19,
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
    oitenta: 80, noventa: 90,
  },

  ordinals: {
    primeiro: 1, primeira: 1, segundo: 2, segunda: 2, terceiro: 3, terceira: 3,
    quarto: 4, quinto: 5, sexto: 6, sétimo: 7, setimo: 7, oitavo: 8, nono: 9, décimo: 10,
    '1º': 1, '2º': 2, '3º': 3,
  },

  units: {
    hour: ['hora', 'horas', 'hr'],
    min: ['minuto', 'minutos', 'min'],
    sec: ['segundo', 'segundos', 'seg'],
  },

  fractions: {
    meio: 0.5, meia: 0.5, metade: 0.5, quarto: 0.25, quarta: 0.25,
  },

  homophones: {
    paso: 'passo', passso: 'passo', passu: 'passo', prossimo: 'proximo', proximu: 'proximo',
    timar: 'timer', taimer: 'timer', timmer: 'timer', timers: 'timer',
    minutus: 'minutos', minuts: 'minutos', minurtos: 'minutos',
    segundus: 'segundos', segundoss: 'segundos',
    repeti: 'repete', reperti: 'repete',
    sinco: 'cinco', seti: 'sete', vinti: 'vinte', trez: 'três',
    quarrenta: 'quarenta', quatro: 'quatro', quatru: 'quatro',
    cincoenta: 'cinquenta', sessenta: 'sessenta',
    obrigadu: 'obrigado', vallleu: 'valeu', disliga: 'desliga', cansela: 'cancela',
    ingredientis: 'ingredientes', ingredients: 'ingredientes',
    tempertura: 'temperatura', temperaura: 'temperatura', fornu: 'forno',
    alarmi: 'alarme', alimenta: 'alarme', entedi: 'entendi',
    simple: 'simples', calars: 'calar', calarr: 'calar', falars: 'falar',
    começarr: 'começa', comecarr: 'começa', terminou: 'terminei',
  },

  phrases: {
    next: [
      'próximo passo', 'avance', 'avançar', 'avanca', 'continua',
      'continue', 'vai em frente', 'segue', 'próximo', 'próxima etapa',
      'passa para o próximo passo', 'vai para o próximo passo', 'pode continuar',
      'vamos em frente', 'segue o passo', 'continua o passo', 'prossegue',
      'passa para a próxima', 'próximo passo por favor', 'passo seguinte', 'seguinte',
      'avante', 'vai avante', 'vamos avante',
    ],
    prev: [
      'volta', 'voltar', 'passo anterior', 'anterior', 'volta um passo',
      'volta para o passo anterior', 'retrocede', 'retroceder', 'volta atrás',
      'passo de trás', 'volta para trás', 'retorna', 'volta para a etapa anterior',
      'anterior por favor',
    ],
    first: [
      'primeiro passo', 'volta ao início', 'recomeça', 'recomeça do começo',
      'do começo', 'desde o início', 'reinicia', 'volta para o começo',
      'começa de novo', 'primeira etapa', 'início', 'reset', 'volta ao primeiro passo',
      'começa do zero',
    ],
    last: [
      'último passo', 'final', 'vai para o fim', 'pula para o fim', 'última etapa',
      'fim da receita', 'passo final', 'vai para o último passo', 'passo derradeiro',
      'última instrução',
    ],
    goto: [
      'vai para o passo', 'vai ao passo', 'pula para o passo', 'para o passo',
      'me leva ao passo', 'volta ao passo', ['passo', 1.6], 'vai para', 'pula para',
      'passo número', 'avança para o passo',
      ['segundo passo', 2.9], ['terceiro passo', 2.9], ['quarto passo', 2.9],
      ['quinto passo', 2.9], ['sexto passo', 2.9], ['sétimo passo', 2.9],
      ['oitavo passo', 2.9], ['nono passo', 2.9], ['décimo passo', 2.9],
    ],
    repeat: [
      'repete', 'repetir', 'repete isso', 'repete por favor', 'de novo',
      'mais uma vez', 'outra vez', 'como é que é', 'pode repetir', 'repete o passo',
      'fala de novo', 'diz de novo', 'desculpa', 'desculpe', 'não ouvi',
      'não ouvi direito', 'repete aí', 'repete mais uma vez',
    ],
    clarify: [
      'explica', 'explicar', 'o que você quer dizer', 'o que significa', 'como faço',
      'não entendi bem', 'em palavras simples', 'mais simples', 'explica melhor',
      'me explica', 'como assim', 'explica o passo', 'não sei fazer',
      'não ficou claro', 'me ajuda a entender', 'não compreendi', 'não entendi',
      'entender melhor', 'quero entender melhor',
    ],
    ingredients: [
      'o que eu preciso', 'quais ingredientes', 'ingredientes', 'lista de ingredientes',
      'lê os ingredientes', 'o que mais eu preciso', 'o que vai',
      'me mostra os ingredientes', 'ingredientes deste passo', 'a lista completa',
      'lê a lista toda', 'lê a lista completa', 'me fala todos os ingredientes',
      'quais são os ingredientes', 'o que entra na receita',
      'o que preciso para este passo', 'ingrediente para este passo', 'um ingrediente deste passo',
      'todos os ingredientes', 'todos os ingredientes da receita',
    ],
    ingredient_qty: [
      'quanto', 'quantos', 'quanta', 'quantas', 'quanto de', 'quanto precisa',
            'quanto eu uso', 'qual a quantidade', 'quanto devo usar', 'quantos eu preciso',
      'quanto do', 'quanto vai', 'quanto é',
    ],
    timer_start: [
      'inicia o timer', 'começa o timer', 'liga o timer', 'põe um timer',
      'coloca um timer', 'timer para', 'define um timer para', 'um timer de',
      'novo timer', 'alarme para', 'me acorda em', 'contagem regressiva',
      ['timer', 2.2], 'marca um timer', 'inicia a contagem', 'define o timer para',
      'liga o cronômetro',
    ],
    timer_stop: [
      'para o timer', 'para o alarme', 'cancela o timer', 'cancela todos os timers',
      'desliga o timer', 'para tudo', 'desliga o alarme', 'tira o timer',
      'para o cronômetro', 'cancela o alarme', 'para todos os timers',
      ['para', 1.7], 'desliga todos os timers',
    ],
    timer_status: [
      'quanto tempo falta', 'quanto falta', 'quanto tempo resta', 'tempo restante',
      'falta muito', 'quanto tempo ainda', 'como está o timer', 'verifica o timer',
      'quanto tempo falta no timer', 'quanto tempo tem no timer',
      'quanto resta no timer', 'checa o timer',
    ],
    temperature: [
      'que temperatura', 'qual temperatura', 'a que temperatura', 'quanto quente',
      'temperatura do forno', 'quantos graus', 'qual a temperatura',
      'que temperatura devo usar', 'a que graus', 'temperatura', 'em que temperatura',
      'que temperatura vai o forno',
    ],
    duration: [
      'quanto tempo leva', 'quanto tempo demora', 'tempo de cozimento',
      'quanto tempo no forno', 'quanto tempo cozinha', 'tempo total', 'duração',
      'quanto tempo fica no forno', 'quanto tempo leva para cozinhar',
      'quanto tempo preciso', 'quanto tempo demora este passo',
    ],
    wait: [
      'espera', 'espera um pouco', 'um segundo', 'um momento', 'só um instante',
      'um instante', 'instante', 'calma', 'ainda não', 'não vai', 'não continua',
      'espera aí', 'devagar', 'segura', 'espera um segundo', 'não avança ainda',
      'espera mais um pouco',
    ],
    sleep: [
      'para de ouvir', 'silêncio', 'fica quieto', 'mudo', 'desliga o microfone',
      'modo silencioso', 'vai dormir', 'pode calar', 'cala a boca', 'quieto',
      'para de escutar', 'não escuta mais', 'microfone desligado',
    ],
    quit: [
      'para de cozinhar', 'sai', 'sair', 'sair da receita', 'terminei de cozinhar',
      'acabei', 'terminei', 'fecha a receita', 'desliga tudo', 'tchau', 'até mais',
      'acabou', 'finaliza a receita', 'fecha tudo', 'encerra a receita',
    ],
    thanks: [
      'obrigado', 'obrigada', 'muito obrigado', 'muito obrigada', 'valeu',
      'agradeço', 'obrigado mesmo', 'valeu mesmo', 'muito obrigada por tudo',
      'agradeço muito',
    ],
    greet: [
      'oi', 'olá', 'bom dia', 'boa tarde', 'boa noite', 'e aí', 'oi tudo bem',
      'olá preppy', 'bom dia preppy', 'oi preppy', 'e aí tudo bem',
    ],
    affirm: [
      'sim', 'isso', 'certo', 'correto', 'claro', 'com certeza', 'exatamente',
      'pode ser', 'tá bom', 'está certo', 'beleza', 'combinado', 'é isso',
      'isso mesmo', 'sem dúvida',
    ],
    deny: [
      ['não', 2.6], 'não mesmo', 'errado', 'nada disso', 'de jeito nenhum', 'não obrigado',
      'negativo', 'não está certo', 'nem pensar', 'não quero', 'não é isso',
      'nada a ver',
    ],
  },

  keywords: {
    next: [['próximo', 1.5], ['proximo', 1.5], ['continua', 1.4], ['avance', 1.4], ['segue', 1.3]],
    prev: [['volta', 1.5], ['anterior', 1.5], ['retrocede', 1.4]],
    repeat: [['repete', 1.5], ['repetir', 1.4], ['novamente', 1.3]],
    clarify: [['explica', 1.5], ['entendi', 1.3], ['significa', 1.2]],
    ingredients: [['ingredientes', 1.7], ['ingrediente', 1.4], ['lista', 1.2]],
    ingredient_qty: [['quanto', 1.5], ['quantos', 1.5], ['quantidade', 1.6]],
    timer_start: [['timer', 1.4], ['cronômetro', 1.4], ['alarme', 1.2]],
    timer_stop: [['cancela', 1.5], ['desliga', 1.4], ['para', 1.2]],
    timer_status: [['falta', 1.4], ['restante', 1.3], ['resta', 1.2]],
    temperature: [['temperatura', 2.0], ['forno', 1.0], ['graus', 1.4]],
    duration: [['duração', 1.4], ['cozimento', 1.3], ['demora', 1.3]],
    wait: [['espera', 1.6], ['momento', 1.2], ['instante', 1.2], ['calma', 1.2]],
    sleep: [['silêncio', 1.6], ['quieto', 1.4], ['microfone', 1.4]],
    quit: [['terminei', 1.5], ['acabei', 1.4], ['sair', 1.4]],
    thanks: [['obrigado', 1.6], ['obrigada', 1.6], ['valeu', 1.5]],
    greet: [['oi', 1.4], ['olá', 1.6], ['bom', 1.0]],
    affirm: [['sim', 1.6], ['certo', 1.4], ['claro', 1.4]],
    deny: [['não', 1.6], ['errado', 1.4]],
  },

  wordExtras: [
    'que', 'qual', 'quais', 'como', 'quando', 'onde', 'quem', 'porque', 'por que',
    'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'com', 'sem', 'para', 'ao',
    'eu', 'você', 'voce', 'tu', 'me', 'te', 'se', 'isso', 'esse', 'essa', 'este',
    'preciso', 'precisa', 'posso', 'pode', 'quero', 'queria', 'devo', 'deve',
    'mostra', 'fala', 'lê', 'le', 'diz', 'põe', 'poe', 'coloca', 'define',
    'manteiga', 'acucar', 'ovos', 'leite', 'farinha', 'cebola', 'alho', 'sal',
    'minuto', 'minutos', 'hora', 'horas', 'segundo', 'segundos',
  ],

  protectedWords: ['não', 'nao', 'nunca', 'stop', 'passo', 'primeiro', 'último', 'dois', 'três'],
};

export default pack;
