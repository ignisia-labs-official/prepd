// intent-lang-en.js - English language pack for intent-engine.
// Data only. The engine compiles this into Maps/tries once, at pack load.

export const pack = {
  code: 'en',
  name: 'English',
  seg: 'space',
  fold: true,

  // politeness and hesitation, removed before matching (multi-word entries too)
  fillers: [
    'um', 'umm', 'uh', 'uhh', 'er', 'erm', 'ah', 'ahh', 'hmm', 'mm', 'mhm',
    'please', 'pls', 'plz', 'kindly',
    'can you', 'could you', 'would you', 'will you', 'can you please', 'could you please',
    'would you mind', 'i want you to', 'i would like you to',
    'hey', 'okay', 'ok', 'so', 'just', 'well', 'like', 'actually', 'basically',
    'now', 'then please', 'for me', 'preppy', 'whats',
  ],

  // wake name and its common mis-transcriptions
  wake: [
    'preppy', 'preppie', 'preppy s', 'preppys', 'prep e', 'prep ee', 'prep he',
    'peppy', 'pre p', 'prepi', 'prep i', 'prepp', 'prep', 'preppy bot',
  ],
  wakeStart: ['pretty', 'prep'],

  // "don't repeat", "not next"
  negators: ['not', 'never', 'dont', 'doesnt', 'didnt', 'isnt', 'arent', 'wont', 'cannot'],

  connectors: ['and'],
  articles: ['a', 'an', 'the'],
  conjunctions: ['and', 'then', 'also', 'plus'],

  allWords: ['all', 'everything', 'every', 'entire', 'whole', 'both', 'full', 'complete'],

  // default evidence weight per intent; individual entries can override with [text, weight]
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

  stepWords: ['step', 'steps', 'stage', 'instruction', 'instructions', 'part', 'move'],
  stepHomophones: ['stop'],
  gotoHomophones: { for: 4, fore: 4, to: 2, too: 2, tu: 2 },

  numbers: {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
    nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70,
    eighty: 80, ninety: 90,
  },

  ordinals: {
    first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8,
    ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14,
    fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19,
    twentieth: 20,
    '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5, '6th': 6, '7th': 7, '8th': 8,
    '9th': 9, '10th': 10,
  },

  units: {
    hour: ['hour', 'hours', 'hr', 'hrs'],
    min: ['minute', 'minutes', 'min', 'mins'],
    sec: ['second', 'seconds', 'sec', 'secs'],
  },

  fractions: {
    half: 0.5, halves: 0.5, 'a half': 0.5, quarter: 0.25, quarters: 0.25,
  },

  homophones: {
    nest: 'next', nex: 'next', necks: 'next', nexts: 'next', nextt: 'next',
    repeats: 'repeat', repeet: 'repeat', repete: 'repeat', repeatd: 'repeat',
    timmer: 'timer', tiner: 'timer', timber: 'timer', timers: 'timer', tymers: 'timer',
    minuets: 'minutes', mintes: 'minutes', minuits: 'minutes',
    secconds: 'seconds', secounds: 'seconds', secs: 'seconds',
    hovers: 'hours', ours: 'hours',
    stoped: 'stopped', 'to': 'to', too: 'two',
    tempature: 'temperature', temprature: 'temperature', tempreture: 'temperature',
    ingrediants: 'ingredients', ingreedients: 'ingredients', ingredience: 'ingredients',
    explaining: 'explain', explainaing: 'explain', listenings: 'listening',
    holds: 'hold', thens: 'then', thats: 'that', stops: 'stop', wants: 'want',
    muchs: 'much', forwards: 'forward', backwards: 'backward',
    understands: 'understand', ovens: 'oven', temporature: 'temperature',
    prev: 'previous', previus: 'previous', previos: 'previous', bak: 'back',
    bac: 'back', bck: 'back', backwords: 'backwards', wate: 'wait', quite: 'quiet',
    slipe: 'sleep', sleap: 'sleep', qwit: 'quit', quitt: 'quit',
  },

  phrases: {
    next: [
      'next', 'next step', 'the next step', 'next one', 'go on', 'go ahead',
      'keep going', 'continue', 'move on', 'move forward', 'advance', 'forward',
      'on to the next', 'on to the next one', 'next step please', 'proceed',
      'carry on', 'go to the next step', 'go forward', 'step forward',
      'keep it moving', 'go to the next one', 'go to the next', 'keep moving',
      'move to the next step', 'on to the next one', 'what is next',
    ],
    prev: [
      'previous', 'previous step', 'go back', 'back', 'back one', 'step back',
      'go back a step', 'one step back', 'go back one', 'return', 'undo step',
      'go backwards', 'the one before', 'before this', 'last one back',
      'back to the previous step', 'go back to the previous step',
      'undo that step', 'go back one move', 'take me back', 'go back one step',
      'move back a step', 'go back one step please',
    ],
    first: [
      'first step', 'go to the first step', 'start over', 'start again', 'restart',
      'from the beginning', 'go to the beginning', 'back to the start',
      'go to the start', 'beginning', 'reset', 'very first step', 'first one',
      'start from scratch', 'from the top', 'go back to the first step',
      'go back to the beginning', 'back to the beginning', 'go to the very beginning',
    ],
    last: [
      'last step', 'final step', 'go to the last step', 'go to the end', 'jump to the end',
      'the end', 'end of the recipe', 'last one', 'finish the steps', 'go to the final step',
      'skip to the end', 'the final step', 'take me to the last step', 'jump to the last step',
    ],
    goto: [
      'go to step', 'go to the step', 'jump to step', 'skip to step', 'switch to step',
      'take me to step', 'go back to step', 'back to step', 'to step', 'go to', 'jump to',
      'skip ahead to step', 'move to step', 'go step', ['step', 1.6], ['take me to', 2.2],
      'number step', 'go to number',
    ],
    repeat: [
      'repeat', 'repeat that', 'repeat it', 'say that again', 'say again', 'again',
      'once more', 'one more time', 'read that again', 'read it again', 'come again',
      'pardon', 'what did you say', 'replay', 'repeat please', ['sorry', 1.8],
      'can you say that again', 'say it again', 'tell me again', 'i missed that',
      'missed that', 'i did not catch that', 'say that one more time',
    ],
    clarify: [
      'explain', 'explain that', 'explain it', 'explain this', 'what do you mean',
      'how do i do that', 'how do i do this', 'i dont understand', 'i do not understand',
      'break it down', 'break that down', 'what does that mean', 'tell me more',
      'simpler', 'in simple words', 'say it simpler', 'what am i supposed to do',
      'i dont get it', 'i dont get that', 'clarify', 'clarify that',
      ['what was that', 3.2], 'i didnt understand', 'explain the step',
      'do not understand', 'dont understand', 'i do not get it', 'explain it again',
      'explaining that', 'explain that again', 'i need an explanation',
    ],
    ingredients: [
      'what do i need', 'what do i need for this', 'what do i need for this step',
      'ingredients', 'what ingredients', 'what are the ingredients',
      'what ingredients do i need', 'what ingredients for this step',
      'read the ingredients', 'read me the ingredients', 'read the ingredient list',
      'read the whole ingredient list', 'read the whole list', 'whole ingredient list',
      'all ingredients', 'all the ingredients', 'ingredient list', 'what goes in',
      'show me the ingredients', 'list the ingredients', 'what else do i need',
      'what do i put in', 'ingredients for this step', 'ingredients for the whole thing',
      'tell me every ingredient', 'give me the full list', 'full ingredient list',
      'read the entire ingredient list', 'read the complete ingredient list',
      'which ingredients do i need', 'which ingredients do i need for this step',
      'what ingredients do i need for this step', 'read out the ingredients',
      'what ingredient for this step', 'what ingredient do i need', 'how many ingredients',
    ],
    ingredient_qty: [
      'how much', 'how many', 'how much of', 'how much of the', 'how much do i need',
      'how many do i need', 'what quantity', 'what quantity of', 'how much should i use',
      'how many should i use', 'quantity of',
    ],
    timer_start: [
      'start the timer', 'start a timer', 'start timer', 'set a timer', 'set the timer',
      'set timer', 'put on a timer', 'give me a timer', 'timer for', 'start a timer for',
      'set a timer for', 'set the timer for', 'start the timer for', 'new timer',
      'alarm for', 'wake me in', 'remind me in', 'countdown', 'start the countdown',
      'time this', 'time it', ['timer', 2.2],
    ],
    timer_stop: [
      'stop the timer', 'stop timer', 'stop the timers', 'stop all timers', 'stop timers',
      'cancel the timer', 'cancel timer', 'cancel all timers', 'kill the timer',
      'turn off the timer', 'end the timer', 'dismiss the timer', 'stop that timer',
      'stop it', 'stop that', 'clear the timer', 'clear the timers', 'stop the alarm',
      'turn off the alarm', 'silence the timer', ['stop', 1.7],
    ],
    timer_status: [
      'how much time is left', 'how much time left', 'how long is left', 'time left',
      'how long left', 'how much longer', 'time remaining', 'remaining time',
      'what is the time', 'how much time is remaining', 'when is the timer',
      'is the timer done', 'how long on the timer', 'how much time on the timer',
      'check the timer', 'time check',
    ],
    temperature: [
      'what temperature', 'what temp', 'how hot', 'at what temperature',
      'oven temperature', 'what heat', 'what setting', 'which temperature',
      'how hot should it be', 'what temperature should the oven be', 'what temperature do i set',
      'what temp should the oven be', 'how hot is the oven', 'what heat setting',
      'what temperature for the oven', 'temperature', 'what is the oven set to',
      'what temperature is the oven', 'how hot should the oven be',
    ],
    duration: [
      'how long does this take', 'how long does it take', 'how long do i cook this',
      'how long should it take', 'cooking time', 'total time', 'how long is this',
      'how many minutes does it take', 'how long does the step take',
      'how long do i bake this', 'how long do i cook it', 'how long will this take',
      'how long does this step take', 'how much time does it take', 'how long in the oven',
    ],
    wait: [
      'wait', 'hold on', 'hang on', 'one second', 'one moment', 'just a second',
      'give me a second', 'give me a minute', 'not yet', 'dont go on', 'do not go on',
      'dont continue', 'do not continue', 'hold that', 'wait a minute', 'hold up',
      'stand by', 'wait for me', 'not now', 'hold on a second', 'wait a moment',
      'not so fast', 'slow down',
    ],
    sleep: [
      'stop listening', 'go to sleep', 'sleep', 'mute', 'be quiet', 'quiet',
      'silence', 'quiet down', 'stop the mic', 'stop the microphone', 'mic off',
      'sleep mode', 'go quiet', 'shut up', 'hush', 'be silent',
    ],
    quit: [
      'stop cooking', 'exit', 'im finished cooking', 'i am finished cooking',
      'finish cooking', 'end cooking', 'quit', 'quit cooking', 'done cooking',
      'turn off', 'shut down', 'stop the recipe', 'end the recipe', 'im done',
      'i am done', 'all done', 'we are done', 'goodbye', 'bye', 'close the recipe',
      'i finished', 'im finished', 'stop the cooking', 'exit the recipe',
    ],
    thanks: [
      'thanks', 'thank you', 'thank you so much', 'thanks a lot', 'cheers',
      'much appreciated', 'appreciate it', 'ty', 'thx', 'many thanks',
      'thanks so much', 'thank you very much',
    ],
    greet: [
      'hello', 'hi', 'hello there', 'hi there', 'good morning', 'good evening',
      'good afternoon', 'morning', 'yo', 'greetings', 'how are you', 'hello preppy',
    ],
    affirm: [
      'yes', 'yeah', 'yep', 'yup', 'sure', 'correct', 'right', 'absolutely',
      'definitely', 'of course', 'sounds good', 'that is right', 'yes please',
      'yes that is right', 'exactly', 'true', 'affirmative', 'yes do it',
    ],
    deny: [
      'no', 'nope', 'nah', 'no thanks', 'not really', 'negative', 'wrong',
      'incorrect', 'dont', 'do not', 'no way', 'that is wrong', 'no do not',
      'absolutely not', 'no i dont want that',
    ],
  },

  keywords: {
    next: [['next', 1.3], ['forward', 1.1], ['continue', 1.1]],
    prev: [['back', 1.2], ['previous', 1.3]],
    repeat: [['repeat', 1.2], ['again', 1.1]],
    clarify: [['explain', 1.2]],
    ingredients: [['ingredients', 1.3], ['ingredient', 1.1]],
    ingredient_qty: [['much', 0.9], ['many', 0.9]],
    timer_start: [['timer', 1.2]],
    timer_stop: [['cancel', 1.2]],
    timer_status: [['remaining', 1.1]],
    temperature: [['temperature', 1.3], ['oven', 0.8], ['heat', 1.0]],
    duration: [['duration', 1.1]],
    wait: [['wait', 1.2], ['moment', 0.9]],
    sleep: [['mute', 1.2], ['quiet', 1.2]],
    quit: [['quit', 1.3], ['exit', 1.2]],
    thanks: [['thanks', 1.6], ['appreciated', 1.6]],
    greet: [['hello', 1.2], ['hi', 1.0]],
    affirm: [['yes', 1.2]],
    deny: [['no', 1.2]],
  },

  // words that only help the merged-word splitter; they carry no intent
  wordExtras: [
    'how', 'what', 'which', 'when', 'where', 'who', 'why', 'is', 'are', 'do', 'does',
    'did', 'i', 'you', 'me', 'my', 'us', 'we', 'it', 'that', 'this', 'there', 'here',
    'for', 'of', 'in', 'on', 'at', 'with', 'from', 'number', 'list', 'full', 'read',
    'tell', 'show', 'give', 'set', 'start', 'go', 'stop', 'say', 'one', 'two', 'three',
    'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'minutes', 'seconds', 'hours',
    'am', 'was', 'were', 'meant', 'supposed', 'need', 'want', 'help', 'know', 'much',
    'many', 'whole', 'entire', 'complete', 'sure', 'hot', 'cold', 'temp', 'move',
  ],

  protectedWords: ['no', 'not', 'never', 'stop', 'step', 'first', 'last', 'one', 'two', 'three'],
};

export default pack;
