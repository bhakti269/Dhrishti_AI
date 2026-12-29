const wake = /^(?:(?:hey|hi|hello|okay),?\s+(?:drishti ai|[dt]?h?r+[aeiou]+s+h?t+h?(?:i|ee|y|ie|e))|(?:हे|हाय|हेलो)\s*दृष्टि|(?:ಹೇ|ಹಾಯ್|ಹಲೋ)\s*ದೃಷ್ಟಿ)(?=$|[\s,.!?])[,\s.!?]*/iu

// What a student can say in Hindi and Kannada for each command. The first phrase
// is the one the help reads out, so the help can never list a command that is missing.
export const PHRASES = {
  hi: {
    play: ['चलाओ', 'चलाएँ', 'चलाइए', 'प्ले', 'ग्राफ़ चलाओ', 'ग्राफ़ सुनाओ'],
    pause: ['रुको', 'रुकिए', 'रोको', 'रोकें'],
    next: ['अगला', 'अगली रीडिंग', 'आगे'],
    previous: ['पिछला', 'पिछली रीडिंग', 'पीछे'],
    first: ['पहली रीडिंग'],
    last: ['आखिरी रीडिंग', 'अंतिम रीडिंग'],
    'describe graph': ['ग्राफ़ जानकारी', 'ग्राफ़ की जानकारी'],
    'repeat question': ['सवाल दोहराओ', 'सवाल दोहराइए', 'प्रश्न दोहराओ'],
    'table mode': ['तालिका मोड', 'टेबल मोड'],
    'sound mode': ['आवाज़ मोड', 'साउंड मोड'],
    'slow speed': ['धीमी गति'],
    'normal speed': ['सामान्य गति'],
    hint: ['संकेत', 'संकेत दो', 'संकेत दीजिए', 'हिंट'],
    'list lessons': ['पाठ सूची', 'पाठों की सूची'],
    'next lesson': ['अगला पाठ', 'अगला ग्राफ़'],
    'previous lesson': ['पिछला पाठ', 'पिछला ग्राफ़'],
    'read answer': ['उत्तर पढ़ो', 'उत्तर पढ़िए', 'उत्तर सुनाओ'],
    'clear answer': ['उत्तर मिटाओ', 'उत्तर मिटाइए'],
    'submit answer': ['उत्तर भेजो', 'उत्तर भेजें', 'उत्तर भेजिए'],
    'close assistant': ['असिस्टेंट बंद करो', 'असिस्टेंट बंद करें', 'सहायक बंद करो'],
    'stop listening': ['सुनना बंद करो', 'सुनना बंद करें', 'सुनना बंद कीजिए'],
    help: ['मदद', 'सहायता'],
  },
  kn: {
    play: ['ಪ್ಲೇ ಮಾಡಿ', 'ಪ್ಲೇ ಮಾಡು', 'ಪ್ಲೇ'],
    pause: ['ನಿಲ್ಲಿಸಿ', 'ನಿಲ್ಲಿಸು'],
    next: ['ಮುಂದೆ', 'ಮುಂದಿನ ರೀಡಿಂಗ್'],
    previous: ['ಹಿಂದೆ', 'ಹಿಂದಿನ ರೀಡಿಂಗ್'],
    first: ['ಮೊದಲ ರೀಡಿಂಗ್'],
    last: ['ಕೊನೆಯ ರೀಡಿಂಗ್'],
    'describe graph': ['ಗ್ರಾಫ್ ಮಾಹಿತಿ'],
    'repeat question': ['ಪ್ರಶ್ನೆ ಮತ್ತೆ ಹೇಳಿ', 'ಪ್ರಶ್ನೆ ಮತ್ತೆ ಹೇಳು'],
    'table mode': ['ಕೋಷ್ಟಕ ಮೋಡ್', 'ಟೇಬಲ್ ಮೋಡ್'],
    'sound mode': ['ಧ್ವನಿ ಮೋಡ್', 'ಸೌಂಡ್ ಮೋಡ್'],
    'slow speed': ['ನಿಧಾನ ವೇಗ'],
    'normal speed': ['ಸಾಮಾನ್ಯ ವೇಗ'],
    hint: ['ಸುಳಿವು', 'ಸುಳಿವು ಕೊಡಿ', 'ಸುಳಿವು ಕೊಡು'],
    'list lessons': ['ಪಾಠಗಳ ಪಟ್ಟಿ'],
    'next lesson': ['ಮುಂದಿನ ಪಾಠ', 'ಮುಂದಿನ ಗ್ರಾಫ್'],
    'previous lesson': ['ಹಿಂದಿನ ಪಾಠ', 'ಹಿಂದಿನ ಗ್ರಾಫ್'],
    'read answer': ['ಉತ್ತರ ಓದಿ', 'ಉತ್ತರ ಓದು'],
    'clear answer': ['ಉತ್ತರ ಅಳಿಸಿ', 'ಉತ್ತರ ಅಳಿಸು'],
    'submit answer': ['ಉತ್ತರ ಕಳುಹಿಸಿ', 'ಉತ್ತರ ಕಳುಹಿಸು'],
    'close assistant': ['ಸಹಾಯಕ ಮುಚ್ಚಿ', 'ಸಹಾಯಕ ಮುಚ್ಚು'],
    'stop listening': ['ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ', 'ಕೇಳುವುದು ನಿಲ್ಲಿಸಿ'],
    help: ['ಸಹಾಯ'],
  },
}

// Speech services spell the same Hindi word with or without the dot below a
// letter (पढ़ो / पढो) and with ँ or ं, so both are treated as one spelling.
export const fold = (text) => text.normalize('NFC').replace(/\u200b|\u200c|\u200d|\u093c/g, '').replace(/\u0901/g, '\u0902').toLowerCase().replace(/\s+/g, ' ').trim()

const ACTIONS = new Map(Object.values(PHRASES).flatMap((byAction) =>
  Object.entries(byAction).flatMap(([action, phrases]) => phrases.map((phrase) => [fold(phrase), action]))))

const NUMBERS = new Map([
  'एक दो तीन चार पाँच छह सात आठ नौ दस',
  'ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು',
].flatMap((words) => words.split(' ').map((word, i) => [fold(word), i + 1])))
const digits = (text) => text.replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966).replace(/[೦-೯]/g, (d) => d.charCodeAt(0) - 0xce6)

// "पाठ दो", "ಪಾಠ 2 ತೆರೆಯಿರಿ" -> open lesson 2
function lessonNumber(body) {
  const said = digits(body).match(/^(?:पाठ|ಪಾಠ) (\S+)(?: (?:खोलो|खोलें|खोलिए|ತೆರೆಯಿರಿ|ತೆರೆ))?$/)?.[1]
  return NUMBERS.get(said) ?? (/^\d+$/.test(said ?? '') ? Number(said) : null)
}

// Speech services often mishear the name ("interesting repeat question"). These
// commands change nothing a student could lose, so they work after a misheard name.
const SAFE = new Set(['play', 'pause', 'next', 'previous', 'first', 'last', 'help', 'hint', 'describe graph',
  'repeat question', 'table mode', 'sound mode', 'slow speed', 'normal speed', 'list lessons', 'next lesson', 'previous lesson'])
const GREETING = /^(?:hey|hi|hello|okay|हे|हाय|हेलो|ಹೇ|ಹಾಯ್|ಹಲೋ)$/u
const DRAFT = /^(?:answer|type|ask|my|मेरा|उत्तर|जवाब|सवाल|ನನ್ನ|ಉತ್ತರ|ಪ್ರಶ್ನೆ|don't|not)$/u

function afterMisheardName(input) {
  const words = fold(input.replace(/[,.!?]/g, ' ')).split(' ')
  if (DRAFT.test(words[0])) return null
  for (const skip of [1, 2, 3]) {
    const said = words.slice(skip).join(' ')
    const action = ACTIONS.get(said) ?? said
    if (!SAFE.has(action)) continue
    // One word such as "play" is common in class talk, so it also needs the greeting.
    const greeted = GREETING.test(words[0])
    if (greeted ? skip > 1 : skip < 3 && said.includes(' ')) return action
  }
  return null
}

export function command(text, active) {
  const input = text.trim().replace(/[.?!।]+$/u, '')
  const prefix = input.match(wake)
  const misheard = prefix ? null : afterMisheardName(input)
  if (misheard) return { wake: true, value: undefined, action: misheard }
  if (!prefix && !active) return null
  const body = input.slice(prefix?.[0].length || 0).trim()
  const found = { wake: Boolean(prefix), value: undefined }
  const spoken = fold(body)
  const known = ACTIONS.get(spoken)
  if (known) return { ...found, action: known }
  const lesson = lessonNumber(spoken)
  if (lesson) return { ...found, action: `open lesson ${lesson}` }
  // Words after "answer" only fill the answer box; sending is its own command.
  if (/[\u0900-\u097f\u0c80-\u0cff]/.test(body) && meaning(body)) return { ...found, action: meaning(body) }
  if (meaning(body) === 'dictate answer') return { ...found, action: 'dictate answer' }
  if (meaning(body) === 'stop listening') return { ...found, action: 'stop listening' }
  const draft = body.match(/^(?:answer|type|ask|my answer is)\s+(.+)/i)
    ?? body.match(/^(?:(?:मेरा\s+)?(?:उत्तर|जवाब)|सवाल|(?:ನನ್ನ\s+)?ಉತ್ತರ|ಪ್ರಶ್ನೆ)\s+(.+)/u)
  return { ...found, action: draft ? 'draft' : body.toLowerCase() || 'wake', value: draft?.[1] }
}

// What people naturally say for each command, after the filler words are removed.
const FILLER = /\b(?:please|can|could|would|will|you|i|i'd|want|need|like|to|the|this|that|a|an|my|me|now|again|and|just|ok|okay|so|um|uh|for|of|drishti)\b/g
const NATURAL = [
  ['stop listening', /^(?:stop listening|(?:turn|switch) off (?:voice control|hands ?free|microphone|mic)|(?:turn|switch) (?:voice control|hands ?free|microphone|mic) off|goodbye|bye)$/],
  ['next lesson', /^(?:go|open|show|give|play|read)? ?(?:next|another|new|different|change) (?:graph|lesson|question|one)$/],
  ['previous lesson', /^(?:go|open|show|read)? ?(?:back)? ?(?:previous|last|old) (?:graph|lesson|question)$/],
  ['repeat question', /^(?:what is|what's|whats|what|tell|read|say|repeat|hear|listen|give|ask)? ?(?:is )?(?:question)(?: is)?$/],
  ['dictate answer', /^(?:answer|answer question|(?:give|say|speak|write|type|record) answer)$/],
  ['submit answer', /^(?:submit|send|submit it|send it|send answer|submit answer)$/],
  ['read answer', /^(?:read|repeat|hear|what is|what's) answer$/],
  ['clear answer', /^(?:clear|delete|remove|erase) (?:answer|it)$/],
  ['hint', /^(?:give|get|hear|say|tell)? ?(?:hint|hints|clue)$/],
  ['describe graph', /^(?:describe|explain|read|tell|show|what is|what's|what does)? ?(?:about|in)? ?(?:describe )?(?:it|graph|chart|picture)(?: information| info| details| about| show| mean)?$|^(?:describe|explain|information|info)$/],
  ['play', /^(?:play|start|begin|resume|continue|hear|listen)(?: graph| sound| music| it| audio| whole graph)*$/],
  ['pause', /^(?:stop|pause|wait|quiet|silence|be quiet|stop talking|stop speaking)(?: graph| sound| music| it| playing)*$/],
  ['next', /^(?:go|read|move)? ?(?:next|forward)(?: point| value| reading| one)?$/],
  ['previous', /^(?:go|read|move)? ?(?:previous|back|backward)(?: point| value| reading| one)?$/],
  ['first', /^(?:go|read)? ?first(?: point| value| reading| one)?$/],
  ['last', /^(?:go|read)? ?last(?: point| value| reading| one)?$/],
  ['open assistant', /^(?:open|start|show|use|call|talk)? ?(?:ai )?(?:voice )?(?:assistant|tutor|robot)$/],
  ['close assistant', /^(?:close|hide|exit|stop) (?:ai )?(?:voice )?(?:assistant|tutor|robot)$/],
  ['help', /^(?:help|commands|options|what say|what do|what are commands)$/],
]

// Hindi and Kannada: each word is one idea, whatever its ending or order, and the
// ideas together name the command. A word that is not listed (such as "bus") means
// the sentence is not a command. Kannada joins endings on, so its words are stems.
const IDEAS = {
  hi: {
    skip: 'को का की के से में पर मुझे मैं हम कृपया प्लीज ज़रा फिर दोबारा वापस अब यह ये इस मेरा मेरी अपना अपनी एक आप तुम तो और सकते सकता हैं है हो हूँ लो करो करें कीजिए कर करना करके दो दीजिए दें दे देना देनी जाओ जाइए जाएँ चाहता चाहती चाहिए क्या कौनसा सा बार ओके',
    graph: 'ग्राफ़ चार्ट', lesson: 'पाठ लेसन', question: 'सवाल प्रश्न क्वेश्चन', answer: 'उत्तर जवाब आंसर',
    play: 'चलाओ चलाएँ चलाइए चलाना चला प्ले सुनाओ सुनाइए सुनाएँ सुनना सुनाना शुरू बजाओ बजाइए',
    read: 'दोहराओ दोहराइए दोहराएँ पढ़ो पढ़िए पढ़ें बताओ बताइए बताएँ बोलो बोलिए रिपीट',
    send: 'भेजो भेजें भेजिए भेज भेजना सबमिट सेंड', clear: 'मिटाओ मिटाइए मिटा हटाओ हटाइए हटा क्लियर डिलीट',
    next: 'अगला अगली अगले आगे नेक्स्ट दूसरा दूसरी', back: 'पिछला पिछली पिछले पीछे',
    stop: 'रुको रुकिए रोको रोकें रोकिए रोक बंद स्टॉप', open: 'खोलो खोलें खोलिए खोल ओपन',
    info: 'जानकारी बारे समझाओ समझाइए वर्णन', hint: 'संकेत हिंट इशारा', help: 'मदद सहायता हेल्प',
    point: 'रीडिंग बिंदु पॉइंट', assistant: 'एआई ए आई ai सहायक असिस्टेंट वॉइस वॉयस आवाज़ रोबोट ट्यूटर', mic: 'माइक माइक्रोफ़ोन',
  },
  kn: {
    assistant: 'ಎಐ ಏಐ ai ಸಹಾಯಕ ಅಸಿಸ್ಟೆಂಟ್ ಧ್ವನಿ ವಾಯ್ಸ್ ರೋಬೋ ಟ್ಯೂಟರ್', mic: 'ಮೈಕ್ ಕೇಳುವು',
    graph: 'ಗ್ರಾಫ್ ಗ್ರಾಫಿ ಗ್ರಾಫ ಚಾರ್ಟ್ ನಕ್ಷೆ', lesson: 'ಪಾಠ', question: 'ಪ್ರಶ್ನೆ', answer: 'ಉತ್ತರ ಆನ್ಸರ್',
    play: 'ಪ್ಲೇ ನುಡಿಸ ಕೇಳಿಸ ಕೇಳಬೇಕು ಕೇಳಿ ಶುರು ಆರಂಭ', read: 'ಹೇಳ ಹೇಳಿ ಓದ ಓದಿ ಏನು ತಿಳಿಸ ರಿಪೀಟ್',
    send: 'ಕಳುಹಿಸ ಕಳಿಸ ಸಬ್ಮಿಟ್ ಸಬ್ಮಿಟ ಸೆಂಡ್', clear: 'ಅಳಿಸ ತೆಗೆದು ಕ್ಲಿಯರ್ ಡಿಲೀಟ್',
    next: 'ಮುಂದ ಮುಂದಿ ನೆಕ್ಸ್ಟ್ ಬೇರೆ', back: 'ಹಿಂದ ಹಿಂದಿ', stop: 'ನಿಲ್ಲ ನಿಲ್ಲಿ ಸ್ಟಾಪ್ ಮುಚ್ಚ ಬಂದ್', open: 'ಓಪನ್ ತೆರೆ',
    info: 'ಮಾಹಿತಿ ವಿವರ ಬಗ್ಗೆ', hint: 'ಸುಳಿವ ಸುಳಿವು ಹಿಂಟ್', help: 'ಸಹಾಯ ಹೆಲ್ಪ್', point: 'ರೀಡಿಂಗ್ ಪಾಯಿಂಟ್ ಬಿಂದು',
    skip: 'ಮಾಡ ಮಾಡಿ ಮಾಡು ಅನ್ನು ವನ್ನು ನನ್ನ ನನಗೆ ಮತ್ತೆ ಮತ್ತೊಮ್ಮೆ ಇನ್ನೊಮ್ಮೆ ದಯವಿಟ್ಟು ಪ್ಲೀಸ್ ಕೊಡ ಕೊಡಿ ಕೊಡು ಒಂದು ಇದು ಈಗ ಬೇಕು ಹೋಗ ಹೋಗಿ ಹೋಗು ಸ್ವಲ್ಪ',
  },
}
const MEANS = new Map(Object.entries({
  play: 'play|graph play|lesson play', pause: 'stop|graph stop|play stop|graph play stop',
  'repeat question': 'question|question read|play question|question info',
  'describe graph': 'info|graph info|graph read|graph info read|info read',
  'next lesson': 'graph next|lesson next|next question|graph next open|lesson next open|graph next play|next open question|next question read',
  'previous lesson': 'back graph|back lesson|back question|back graph open|back lesson open|back graph play',
  next: 'next|next point|next read|next point read|next play', previous: 'back|back point|back read|back point read',
  'submit answer': 'send|answer send', 'clear answer': 'clear|answer clear', 'read answer': 'answer read|answer play',
  'dictate answer': 'answer|answer question', hint: 'hint|hint read', help: 'help|help read',
  'open assistant': 'assistant|assistant open|assistant play', 'close assistant': 'assistant stop', 'stop listening': 'mic stop',
}).flatMap(([action, ways]) => ways.split('|').map((way) => [way.split(' ').sort().join(' '), action])))
const WORDS = Object.fromEntries(Object.entries(IDEAS).map(([lang, ideas]) =>
  [lang, Object.entries(ideas).flatMap(([idea, words]) => fold(words).split(' ').map((word) => [word, idea]))]))

function indianMeaning(text) {
  const words = fold(text.replace(/[,.!?।“”"]/g, ' ')).split(' ')
  const lang = /[\u0c80-\u0cff]/.test(text) ? 'kn' : 'hi'
  const ideas = new Set()
  for (const word of words) {
    const idea = WORDS[lang].find(([stem]) => word === stem || (lang === 'kn' && stem.length > 2 && word.startsWith(stem)))?.[1]
    if (!idea) return null
    if (idea !== 'skip') ideas.add(idea)
  }
  return MEANS.get([...ideas].sort().join(' ')) ?? null
}

// The command a natural sentence means, or null.
export function meaning(text) {
  if (/[\u0900-\u097f\u0c80-\u0cff]/.test(text)) return indianMeaning(text)
  const said = text.toLowerCase().replace(/[,.!?]/g, ' ')
  if (/\b(?:don't|do not|not|never)\b/.test(said)) return null
  const core = said.replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
  return NATURAL.find(([, pattern]) => core && pattern.test(core))?.[0] ?? null
}

const list = (lang) => Object.values(PHRASES[lang]).map(([phrase]) => phrase).join(', ')
export const ALL_COMMANDS = 'Say keyboard shortcuts, focus player, repeat, read feedback, play, pause, describe graph, repeat question, first, next, previous, last, mark start, mark end, replay section, slow speed, normal speed, table mode, sound mode, voice on, voice off, English, Hindi, Kannada, list lessons, open lesson two, next lesson, previous lesson, start practice, skip practice, read instructions, try step, next step, previous step, finish practice, exit practice, hint, compare, dictate answer, read answer, clear answer, submit answer, save final answer, close assistant or stop listening. Say answer followed by your words to draft a response.'
export const HELP = {
  en: 'You can say: play, stop, describe graph, repeat question, next, previous, next graph, or hint. To answer, just say your answer, then say submit answer. To finish, say stop listening. For the full list, say all commands.',
  hi: `आप ये कह सकते हैं: ${list('hi')}। कोई पाठ खोलने के लिए “पाठ दो” कहिए। उत्तर लिखवाने के लिए “उत्तर” कहकर अपनी बात बोलिए।`,
  kn: `ನೀವು ಹೀಗೆ ಹೇಳಬಹುದು: ${list('kn')}. ಪಾಠ ತೆರೆಯಲು “ಪಾಠ ಎರಡು” ಎಂದು ಹೇಳಿ. ಉತ್ತರ ಬರೆಸಲು “ಉತ್ತರ” ಎಂದು ಹೇಳಿ ನಿಮ್ಮ ಮಾತು ಹೇಳಿ.`,
}
