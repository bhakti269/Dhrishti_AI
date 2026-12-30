// Everything the student page says or shows, in English, Hindi and Kannada.

// In the order the L key goes through them. Each name is in its own language.
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'kn', name: 'ಕನ್ನಡ' },
]

// UI[lang].keys in the groups the page shows: the group's title and which keys.
export const KEY_GROUPS = [
  { title: 'groupListen', from: 0, to: 6 }, // Space, I, Q, N ... Home / End
  { title: 'groupSection', from: 6, to: 8 }, // [ and ], R
  { title: 'groupSettings', from: 8, to: 12 }, // S, L, V, T
  { title: 'tutorTitle', from: 12, to: 18 }, // A, M, H, C, F, J
]

export function nextLanguage(lang) {
  const i = LANGUAGES.findIndex((l) => l.code === lang)
  return LANGUAGES[(i + 1) % LANGUAGES.length].code
}

const UNIT_WORDS = {
  minutes: { en: ['minute', 'minutes'], hi: 'मिनट', kn: 'ನಿಮಿಷ' },
  seconds: { en: ['second', 'seconds'], hi: 'सेकंड', kn: 'ಸೆಕೆಂಡ್' },
  hours: { en: ['hour', 'hours'], hi: 'घंटे', kn: 'ಗಂಟೆ' },
  km: { en: ['kilometre', 'kilometres'], hi: 'किलोमीटर', kn: 'ಕಿಲೋಮೀಟರ್' },
  m: { en: ['metre', 'metres'], hi: 'मीटर', kn: 'ಮೀಟರ್' },
}

// Other ways a textbook or a teacher writes the same units
const UNIT_SPELLINGS = {
  minutes: ['min', 'mins', 'minute'],
  seconds: ['s', 'sec', 'secs', 'second'],
  hours: ['h', 'hr', 'hrs', 'hour'],
  km: ['kilometre', 'kilometres', 'kilometer', 'kilometers'],
  m: ['metre', 'metres', 'meter', 'meters'],
}

function wordsForUnit(unit) {
  const text = unit.trim().toLowerCase()
  const name = Object.keys(UNIT_WORDS).find((u) => u === text || UNIT_SPELLINGS[u].includes(text))
  return UNIT_WORDS[name]
}

function formatNumber(n) {
  return String(Math.round(n * 100) / 100)
}

export function unitWord(unit, value, lang) {
  const words = wordsForUnit(unit)
  if (!words) return unit
  if (lang !== 'en') return words[lang]
  return value === 1 ? words.en[0] : words.en[1]
}

export function unitName(unit, lang) {
  const words = wordsForUnit(unit)
  if (!words) return unit
  return lang === 'en' ? words.en[1] : words[lang]
}

// "4 minutes, 2 kilometres"
export function describePoint(point, graph, lang) {
  const x = `${formatNumber(point.x)} ${unitWord(graph.x_axis.unit, point.x, lang)}`
  const y = `${formatNumber(point.y)} ${unitWord(graph.y_axis.unit, point.y, lang)}`
  return `${x}, ${y}`
}

// Title, axes, units and how the sound works. It never describes the
// shape of the line: finding the pattern is the student's job.
export function describeGraph(graph, lang) {
  const xa = graph.x_axis
  const ya = graph.y_axis
  const n = graph.points.length
  if (lang === 'hi') {
    return (
      `${graph.title.hi}। ` +
      `आड़ी अक्ष: ${xa.label.hi}, ${unitName(xa.unit, 'hi')} में, ${xa.min} से ${xa.max} तक। ` +
      `खड़ी अक्ष: ${ya.label.hi}, ${unitName(ya.unit, 'hi')} में, ${ya.min} से ${ya.max} तक। ` +
      `${n} रीडिंग हैं। ज़्यादा ${ya.label.hi} का मतलब ऊँचा सुर। बाएँ से दाएँ: ${xa.label.hi}।`
    )
  }
  if (lang === 'kn') {
    // Kannada endings change with the word before them, so names stand alone here.
    return (
      `${graph.title.kn}. ` +
      `ಅಡ್ಡ ಅಕ್ಷ: ${xa.label.kn}, ಏಕಮಾನ ${unitName(xa.unit, 'kn')}, ${xa.min} ರಿಂದ ${xa.max} ವರೆಗೆ. ` +
      `ಲಂಬ ಅಕ್ಷ: ${ya.label.kn}, ಏಕಮಾನ ${unitName(ya.unit, 'kn')}, ${ya.min} ರಿಂದ ${ya.max} ವರೆಗೆ. ` +
      `ಒಟ್ಟು ${n} ರೀಡಿಂಗ್ ಇವೆ. ${ya.label.kn} ಹೆಚ್ಚಾದಂತೆ ಸ್ವರ ಎತ್ತರವಾಗುತ್ತದೆ. ಎಡದಿಂದ ಬಲಕ್ಕೆ: ${xa.label.kn}.`
    )
  }
  return (
    `${graph.title.en}. ` +
    `Across: ${xa.label.en}, in ${unitName(xa.unit, 'en')}, from ${xa.min} to ${xa.max}. ` +
    `Up: ${ya.label.en}, in ${unitName(ya.unit, 'en')}, from ${ya.min} to ${ya.max}. ` +
    `${n} readings. Higher ${ya.label.en.toLowerCase()} makes a higher note. Left to right is ${xa.label.en.toLowerCase()}.`
  )
}

// Every key and what it does, with words for the keys a voice cannot read, such as arrows.
export function describeKeys(lang) {
  const { keys, keyNames } = UI[lang]
  return keys.map(([key, what]) => `${(key.length > 1 && keyNames[key[0]]) || key}: ${what}.`).join(' ')
}

// Table mode reads every reading in one go, like a spoken data table.
export function describeTable(graph, lang) {
  const rows = graph.points.map((p) => describePoint(p, graph, lang))
  if (lang === 'hi') return `${graph.x_axis.label.hi} और ${graph.y_axis.label.hi}: ${rows.join('। ')}।`
  if (lang === 'kn') return `${graph.x_axis.label.kn} ಮತ್ತು ${graph.y_axis.label.kn}: ${rows.join('. ')}.`
  return `${graph.x_axis.label.en} and ${graph.y_axis.label.en.toLowerCase()}: ${rows.join('. ')}.`
}

export const UI = {
  en: {
    tagline: 'Hear a graph. Explain what happened.',
    graph: 'Graph',
    question: 'Question',
    info: 'Graph info',
    play: 'Play',
    pause: 'Pause',
    prev: 'Previous reading',
    next: 'Next reading',
    markStart: 'Mark start',
    markEnd: 'Mark end',
    replay: 'Replay section',
    speedNormal: 'Speed: normal',
    speedSlow: 'Speed: slow',
    navLabel: 'Pages',
    navStudent: 'Student',
    navTeacher: 'Teacher',
    language: 'Language',
    voiceOn: 'App voice: on',
    voiceOff: 'App voice: off (screen reader)',
    welcome: 'Press I to hear the graph information, then Space to play.',
    startHint: 'Cannot see the screen? Press any key, and the app will tell you how to start.',
    spokenWelcome: (question) => `Welcome to Drishti AI. To use your voice, press F twice. F is on the left of the middle row of letters, and has a small raised line. To hear all the keys, press J, the other key with a raised line. Your question is: ${question} Press I to hear about the graph, Space to play it, and A to answer. If you use a screen reader, press V to turn my voice off.`,
    keyNames: { '←': 'Left and right arrows', '[': 'Left and right square brackets', H: 'Home and End' },
    answerHelp: 'Answer box. Type your answer, then press Enter. To speak it instead, press Escape, then M.',
    draftSays: (text) => `It says: ${text}`,
    backAtGraph: 'Back at the graph.',
    noControlName: 'This button cannot be read aloud in your language on this device. Press L to change the language.',
    roles: { button: 'Button', link: 'Link', list: 'List. Use the up and down arrows to change it', box: 'Text box', ticked: 'Ticked', notTicked: 'Not ticked', open: 'Open. Press Enter to close', closed: 'Closed. Press Enter to open' },
    playing: 'Playing.',
    paused: 'Paused.',
    end: 'End of the graph.',
    sectionDone: 'End of the section.',
    sectionStart: 'Section start',
    sectionEnd: 'Section end',
    needSection: 'Mark a start with the [ key and a later end with the ] key first.',
    slow: 'Slow speed.',
    normal: 'Normal speed.',
    switchedLang: 'English.',
    // Said when the language has no working voice here; the app then speaks English.
    noVoice: {
      hi: 'The Hindi voice is not working here, so the app speaks English. Text is still shown in Hindi.',
      kn: 'The Kannada voice is not working here, so the app speaks English. Text is still shown in Kannada. On Windows, use Microsoft Edge with the internet for Kannada.',
    },
    replyOnScreen: 'The reply is on the screen, but this device cannot speak that language now. Press L to change the language.',
    voiceOnMsg: 'App voice on.',
    voiceOffMsg: 'App voice off. Your screen reader will read the messages.',
    readings: 'readings',
    motionLibrary: 'Class 9 Motion — practice library',
    teacherGraphs: 'Teacher-published graphs',
    samplesOnly: 'Showing all 10 built-in Motion lessons. Graphs from your teacher appear when the school server is running.',
    keysTitle: 'Keyboard controls',
    groupListen: 'Listen',
    groupSection: 'Section',
    groupSettings: 'Settings',
    playerLabel:
      'Graph player. Space plays or pauses. Left and right arrows step through readings. I gives graph information. A goes to the answer box.',
    graphPicture: 'Picture of the graph for low-vision users',
    tutorTitle: 'AI Voice Assistant',
    tutorIntro: 'Speak or type your answer. Include two graph readings with units to support your reasoning. I will guide you step by step and explain only at the last hint. You can also ask for a reading or key help.',
    askLabel: 'Your answer or question',
    answerLabel: 'Your answer',
    send: 'Send',
    speakAnswer: 'Speak',
    stopListening: 'Stop listening',
    listening: 'Listening. Speak now. (The first time, the browser asks to use the microphone near the address bar: choose Allow.)',
    youSaid: (text) => `You said: ${text}. Press Enter to send it, or correct it first.`,
    hint: 'Give me a hint',
    contrast: 'Hear a steady version',
    contrastIntro: 'A steady version: the same start and end, changing at one steady rate all the way. Compare it with the real graph.',
    contrastDone: 'End of the steady version. Press Space to hear the real graph again.',
    thinking: 'The assistant is thinking.',
    you: 'You',
    tutor: 'Assistant',
    correct: 'Correct!',
    partly: 'Partly supported.',
    notYet: 'Check your reasoning.',
    hintStages: ['Listen', 'Interpret', 'Find readings', 'Worked explanation'],
    hintLevel: (n) => `Hints used: ${n} of 4`,
    emptyAnswer: 'Type or speak an answer or a question first, or ask for a hint.',
    tutorDown: 'The assistant needs the school server, and it is not running. The sound still works.',
    micBlocked: 'The microphone is blocked. Allow it in the browser (the icon at the left of the address bar), or type your answer. Voice typing works in Chrome or Edge.',
    noMic: 'No microphone was found. Plug one in, or type your answer.',
    transcriptionFailed: 'Drishti could not transcribe the clip. Check the backend and try again.',
    micStuck: 'The browser could not open the microphone. Restart the computer, then press F twice. You can still use all the keys.',
    listenNetwork: 'Browser speech is unavailable. Open Voice controls to check offline speech or configured alternatives. You can also use device dictation.',
    listenLanguage: 'This browser cannot do voice typing in this language. Please type your answer.',
    noSpeech: 'I did not hear anything. Try again, or type your answer.',
    listenFailed: 'Voice typing did not work. Please type your answer.',
    noListen: 'This browser cannot do voice typing. Please type your answer.',
    privacyGemini: 'If your answer needs language interpretation, its text may be sent to Google Gemini to select a hint. Do not include personal information. Graph feedback is checked locally.',
    privacyOffline: 'Graph evidence is checked on the school computer, with local hints. Your answer is not sent to any AI service.',
    privacyVoice: "Voice typing uses the browser's speech service, which may send your voice to Google or Microsoft. You can always type instead.",
    privacyPilot: 'For the study, your answers and the keys you press are saved on the school computer under your code, never your name.',
    tableOn: 'Table mode: on',
    tableOff: 'Table mode: off',
    readAll: 'Read the table',
    tableOnMsg: 'Table mode. The arrow keys read each reading. Space reads the whole table.',
    tableOffMsg: 'Sound mode. Space plays the graph.',
    notInTable: 'Sound is off in table mode.',
    modeFixed: 'The mode stays the same during a pilot question.',
    pilotTitle: 'Pilot session (for the teacher or helper)',
    learnerCode: 'Learner code',
    learnerHint: 'A code like L3. Never a name.',
    codeProblems: {
      empty: 'Type a learner code first.',
      chars: 'Use only letters, numbers, spaces and dashes (at most 20).',
      noNumber: 'Use a code with a number, like L3. Never a name.',
    },
    conditionLabel: 'Condition',
    condDrishti: 'Drishti AI (sound graph and AI assistant)',
    condTable: 'Spoken table (no sound graph, no AI assistant)',
    condShort: { drishti: 'Drishti AI', table: 'Spoken table' },
    coachingLabel: 'Coaching on (untick for the final task)',
    coachingShort: (on) => (on ? 'coaching on' : 'coaching off'),
    startPilot: 'Start timing this question',
    pilotOn: 'Pilot session',
    timing: 'The clock is running. The graph stays the same until the question is finished.',
    finish: 'Finish question',
    saveFinal: 'Save final answer',
    coachingOffIntro: 'Coaching is off for this question. Say or type your final answer, then save it.',
    noCoaching: 'Coaching is off for this question.',
    emptyFinal: 'Say or type your final answer first.',
    answerSaved: 'Your answer is saved. Well done.',
    pilotSaved: (time) => `Saved. Time: ${time}. Choose the next graph and start again.`,
    pilotFailed: 'Could not reach the school server.',
    minutesSeconds: (m, s) => `${m} min ${s} s`,
    seconds: (s) => `${s} s`,
    keys: [
      ['Space', 'Play or pause the whole graph'],
      ['I', 'Hear the graph information'],
      ['Q', 'Hear the question again'],
      ['N', 'Next graph'],
      ['← →', 'Step to the previous or next reading'],
      ['Home / End', 'First or last reading'],
      ['[ and ]', 'Mark the start and end of a section'],
      ['R', 'Replay the marked section'],
      ['S', 'Normal or slow speed'],
      ['L', 'Next language: English, Hindi, Kannada'],
      ['V', 'App voice on or off (use off with a screen reader)'],
      ['T', 'Table mode: hear the readings as a table, without the sound graph'],
      ['A', 'Go to the answer box (Escape comes back to the graph)'],
      ['M', 'Speak your answer or question (press again to stop)'],
      ['H', 'Ask the assistant for a hint'],
      ['C', 'Hear a steady version to compare, when the assistant offers it'],
      ['F', 'Hands-free: use your voice instead of keys'],
      ['J', 'Hear all the keys'],
    ],
  },
  hi: {
    tagline: 'ग्राफ़ सुनिए। बताइए क्या हुआ।',
    graph: 'ग्राफ़',
    question: 'प्रश्न',
    info: 'ग्राफ़ जानकारी',
    play: 'चलाएँ',
    pause: 'रोकें',
    prev: 'पिछली रीडिंग',
    next: 'अगली रीडिंग',
    markStart: 'शुरुआत चिह्नित करें',
    markEnd: 'अंत चिह्नित करें',
    replay: 'हिस्सा दोबारा सुनें',
    speedNormal: 'गति: सामान्य',
    speedSlow: 'गति: धीमी',
    navLabel: 'पेज',
    navStudent: 'विद्यार्थी',
    navTeacher: 'शिक्षक',
    language: 'भाषा',
    voiceOn: 'ऐप की आवाज़: चालू',
    voiceOff: 'ऐप की आवाज़: बंद (स्क्रीन रीडर)',
    welcome: 'ग्राफ़ की जानकारी के लिए I दबाएँ, फिर चलाने के लिए Space दबाएँ।',
    startHint: 'स्क्रीन नहीं देख सकते? कोई भी कुंजी दबाइए, ऐप बताएगा कि शुरुआत कैसे करें।',
    spokenWelcome: (question) => `दृष्टि AI में आपका स्वागत है। अपनी आवाज़ से चलाने के लिए F दो बार दबाइए। F अक्षरों की बीच वाली पंक्ति में बाईं ओर है, और उस पर छोटी उभरी हुई रेखा है। सभी कुंजियाँ सुनने के लिए J दबाइए, उस पर भी उभरी हुई रेखा है। आपका सवाल है: ${question} ग्राफ़ की जानकारी के लिए I, ग्राफ़ चलाने के लिए Space, और उत्तर देने के लिए A दबाइए। अगर आप स्क्रीन रीडर इस्तेमाल करते हैं, तो मेरी आवाज़ बंद करने के लिए V दबाइए।`,
    keyNames: { '←': 'बायाँ और दायाँ तीर', '[': 'बायाँ और दायाँ चौकोर कोष्ठक', H: 'Home और End' },
    answerHelp: 'उत्तर वाला बॉक्स। अपना उत्तर लिखिए, फिर Enter दबाइए। बोलकर उत्तर देने के लिए Escape दबाइए, फिर M।',
    draftSays: (text) => `इसमें लिखा है: ${text}`,
    backAtGraph: 'ग्राफ़ पर वापस।',
    noControlName: 'यह डिवाइस इस बटन को आपकी भाषा में नहीं पढ़ सकता। भाषा बदलने के लिए L दबाइए।',
    roles: { button: 'बटन', link: 'लिंक', list: 'सूची। बदलने के लिए ऊपर और नीचे तीर दबाइए', box: 'लिखने का बॉक्स', ticked: 'चुना हुआ', notTicked: 'चुना हुआ नहीं', open: 'खुला है। बंद करने के लिए Enter दबाइए', closed: 'बंद है। खोलने के लिए Enter दबाइए' },
    playing: 'चल रहा है।',
    paused: 'रुका हुआ।',
    end: 'ग्राफ़ समाप्त।',
    sectionDone: 'हिस्सा समाप्त।',
    sectionStart: 'हिस्से की शुरुआत',
    sectionEnd: 'हिस्से का अंत',
    needSection: 'पहले [ से शुरुआत और ] से बाद का अंत चिह्नित करें।',
    slow: 'धीमी गति।',
    normal: 'सामान्य गति।',
    switchedLang: 'हिन्दी।',
    noVoice: { hi: 'यहाँ हिन्दी आवाज़ काम नहीं कर रही, इसलिए ऐप अंग्रेज़ी में बोलेगा।' },
    replyOnScreen: 'जवाब स्क्रीन पर है, पर यह डिवाइस अभी यह भाषा नहीं बोल सकता। भाषा बदलने के लिए L दबाइए।',
    voiceOnMsg: 'ऐप की आवाज़ चालू।',
    voiceOffMsg: 'ऐप की आवाज़ बंद। आपका स्क्रीन रीडर संदेश पढ़ेगा।',
    readings: 'रीडिंग',
    motionLibrary: 'कक्षा 9 गति — अभ्यास संग्रह',
    teacherGraphs: 'शिक्षक द्वारा प्रकाशित ग्राफ़',
    samplesOnly: 'गति के सभी 10 अभ्यास ग्राफ़ दिखाए जा रहे हैं। स्कूल का सर्वर चलने पर शिक्षक के ग्राफ़ भी दिखेंगे।',
    keysTitle: 'कीबोर्ड नियंत्रण',
    groupListen: 'सुनें',
    groupSection: 'हिस्सा',
    groupSettings: 'सेटिंग',
    playerLabel:
      'ग्राफ़ प्लेयर। Space से चलाएँ या रोकें। बाएँ और दाएँ तीर से रीडिंग बदलें। I से ग्राफ़ की जानकारी। A से उत्तर वाला बॉक्स।',
    graphPicture: 'कम दृष्टि वाले उपयोगकर्ताओं के लिए ग्राफ़ का चित्र',
    tutorTitle: 'AI वॉइस असिस्टेंट',
    tutorIntro: 'अपना उत्तर बोलिए या लिखिए। अपने तर्क के लिए दो रीडिंग और उनकी इकाइयाँ बताइए। मैं एक-एक कदम पर संकेत दूँगा और अंतिम संकेत में समझाऊँगा। आप रीडिंग या कुंजी के बारे में भी पूछ सकते हैं।',
    askLabel: 'आपका उत्तर या सवाल',
    answerLabel: 'आपका उत्तर',
    send: 'भेजें',
    speakAnswer: 'बोलिए',
    stopListening: 'सुनना बंद करें',
    listening: 'सुन रहे हैं। अब बोलिए। (पहली बार ब्राउज़र पता-पट्टी के पास माइक्रोफ़ोन की अनुमति माँगेगा: Allow चुनिए।)',
    youSaid: (text) => `आपने कहा: ${text}। भेजने के लिए Enter दबाइए, या पहले उसे ठीक कीजिए।`,
    hint: 'संकेत दीजिए',
    contrast: 'एक-सी दर वाला रूप सुनें',
    contrastIntro: 'एक-सी दर वाला रूप: वही शुरुआत और वही अंत, पर पूरे समय एक ही दर से बदलता है। इसे असली ग्राफ़ से मिलाइए।',
    contrastDone: 'एक-सी दर वाला रूप समाप्त। असली ग्राफ़ फिर से सुनने के लिए Space दबाइए।',
    thinking: 'असिस्टेंट सोच रहा है।',
    you: 'आप',
    tutor: 'असिस्टेंट',
    correct: 'सही!',
    partly: 'कुछ हद तक सही।',
    notYet: 'अपना तर्क फिर जाँचिए।',
    hintStages: ['सुनिए', 'अर्थ समझिए', 'रीडिंग खोजिए', 'व्याख्या'],
    hintLevel: (n) => `इस्तेमाल किए संकेत: 4 में से ${n}`,
    emptyAnswer: 'पहले उत्तर या सवाल लिखिए या बोलिए, या संकेत माँगिए।',
    tutorDown: 'असिस्टेंट के लिए स्कूल का सर्वर चाहिए, जो अभी नहीं चल रहा। आवाज़ फिर भी काम करती है।',
    micBlocked: 'माइक्रोफ़ोन बंद है। ब्राउज़र में अनुमति दीजिए (पता-पट्टी के बाईं ओर का निशान), या उत्तर लिखिए। बोलकर लिखना Chrome या Edge में काम करता है।',
    noMic: 'कोई माइक्रोफ़ोन नहीं मिला। माइक्रोफ़ोन लगाइए, या उत्तर लिखिए।',
    transcriptionFailed: 'आवाज़ को लिख नहीं सके। सर्वर जाँचें और फिर प्रयास करें।',
    micStuck: 'ब्राउज़र माइक्रोफ़ोन नहीं खोल पाया। कंप्यूटर को रीस्टार्ट कीजिए, फिर F दो बार दबाइए। सभी कुंजियाँ अब भी काम करती हैं।',
    listenNetwork: 'आवाज़ सेवा उपलब्ध नहीं है। “आवाज़ से नियंत्रण” में ऑफ़लाइन विकल्प देखें या डिवाइस पर बोलकर लिखें।',
    listenLanguage: 'यह ब्राउज़र इस भाषा में बोलकर लिखना नहीं कर सकता। कृपया उत्तर लिखिए।',
    noSpeech: 'कुछ सुनाई नहीं दिया। फिर से कोशिश कीजिए, या उत्तर लिखिए।',
    listenFailed: 'बोलकर लिखना काम नहीं किया। कृपया उत्तर लिखिए।',
    noListen: 'यह ब्राउज़र बोलकर लिखना नहीं कर सकता। कृपया उत्तर लिखिए।',
    privacyGemini: 'उत्तर की भाषा समझने की ज़रूरत होने पर उसका पाठ संकेत चुनने के लिए Google Gemini को भेजा जा सकता है। निजी जानकारी न दें। ग्राफ़ की जाँच यहीं होती है।',
    privacyOffline: 'ग्राफ़ की रीडिंग और संकेत स्कूल के कंप्यूटर पर जाँचे जाते हैं। आपका उत्तर किसी AI सेवा को नहीं भेजा जाता।',
    privacyVoice: 'बोलकर लिखने में ब्राउज़र की सेवा आपकी आवाज़ Google या Microsoft को भेज सकती है। आप हमेशा लिखकर भी उत्तर दे सकते हैं।',
    privacyPilot: 'अध्ययन के लिए आपके उत्तर और दबाई गई कुंजियाँ स्कूल के कंप्यूटर पर आपके कोड के साथ सहेजी जाती हैं, नाम के साथ कभी नहीं।',
    tableOn: 'तालिका मोड: चालू',
    tableOff: 'तालिका मोड: बंद',
    readAll: 'तालिका पढ़ें',
    tableOnMsg: 'तालिका मोड। तीर कुंजियाँ हर रीडिंग पढ़ती हैं। Space पूरी तालिका पढ़ता है।',
    tableOffMsg: 'आवाज़ मोड। Space ग्राफ़ चलाता है।',
    notInTable: 'तालिका मोड में आवाज़ बंद है।',
    modeFixed: 'पायलट प्रश्न के दौरान मोड नहीं बदलता।',
    pilotTitle: 'पायलट सत्र (शिक्षक या सहायक के लिए)',
    learnerCode: 'शिक्षार्थी कोड',
    learnerHint: 'L3 जैसा कोड। नाम कभी नहीं।',
    codeProblems: {
      empty: 'पहले शिक्षार्थी कोड लिखिए।',
      chars: 'केवल अक्षर, अंक, स्पेस और डैश (अधिकतम 20)।',
      noNumber: 'अंक वाला कोड लिखिए, जैसे L3। नाम कभी नहीं।',
    },
    conditionLabel: 'स्थिति',
    condDrishti: 'दृष्टि AI (ग्राफ़ की आवाज़ और AI असिस्टेंट)',
    condTable: 'बोली गई तालिका (न ग्राफ़ की आवाज़, न AI असिस्टेंट)',
    condShort: { drishti: 'दृष्टि AI', table: 'बोली गई तालिका' },
    coachingLabel: 'कोचिंग चालू (अंतिम कार्य के लिए हटाएँ)',
    coachingShort: (on) => (on ? 'कोचिंग चालू' : 'कोचिंग बंद'),
    startPilot: 'इस प्रश्न का समय शुरू करें',
    pilotOn: 'पायलट सत्र',
    timing: 'समय चल रहा है। प्रश्न पूरा होने तक ग्राफ़ नहीं बदलेगा।',
    finish: 'प्रश्न पूरा करें',
    saveFinal: 'अंतिम उत्तर सहेजें',
    coachingOffIntro: 'इस प्रश्न के लिए कोचिंग बंद है। अपना अंतिम उत्तर बोलिए या लिखिए, फिर सहेजिए।',
    noCoaching: 'इस प्रश्न के लिए कोचिंग बंद है।',
    emptyFinal: 'पहले अपना अंतिम उत्तर बोलिए या लिखिए।',
    answerSaved: 'आपका उत्तर सहेज लिया गया। शाबाश।',
    pilotSaved: (time) => `सहेजा गया। समय: ${time}। अगला ग्राफ़ चुनिए और फिर शुरू कीजिए।`,
    pilotFailed: 'स्कूल के सर्वर से संपर्क नहीं हो सका।',
    minutesSeconds: (m, s) => `${m} मिनट ${s} सेकंड`,
    seconds: (s) => `${s} सेकंड`,
    keys: [
      ['Space', 'पूरा ग्राफ़ चलाएँ या रोकें'],
      ['I', 'ग्राफ़ की जानकारी सुनें'],
      ['Q', 'सवाल फिर से सुनें'],
      ['N', 'अगला ग्राफ़'],
      ['← →', 'पिछली या अगली रीडिंग'],
      ['Home / End', 'पहली या आख़िरी रीडिंग'],
      ['[ और ]', 'हिस्से की शुरुआत और अंत चिह्नित करें'],
      ['R', 'चिह्नित हिस्सा दोबारा सुनें'],
      ['S', 'सामान्य या धीमी गति'],
      ['L', 'अगली भाषा: अंग्रेज़ी, हिन्दी, कन्नड़'],
      ['V', 'ऐप की आवाज़ चालू या बंद (स्क्रीन रीडर के साथ बंद रखें)'],
      ['T', 'तालिका मोड: ग्राफ़ की आवाज़ के बिना रीडिंग तालिका के रूप में सुनें'],
      ['A', 'उत्तर वाले बॉक्स पर जाएँ (Escape से ग्राफ़ पर वापस)'],
      ['M', 'अपना उत्तर या सवाल बोलिए (रोकने के लिए फिर दबाएँ)'],
      ['H', 'असिस्टेंट से संकेत माँगें'],
      ['C', 'तुलना के लिए एक-सी दर वाला रूप सुनें, जब असिस्टेंट सुझाए'],
      ['F', 'कुंजियों की जगह अपनी आवाज़ से चलाएँ'],
      ['J', 'सभी कुंजियों के बारे में सुनें'],
    ],
  },
  // Written by Claude; a Kannada reader should check it before students use it.
  kn: {
    tagline: 'ಗ್ರಾಫ್ ಕೇಳಿ. ಏನಾಯಿತು ಎಂದು ವಿವರಿಸಿ.',
    graph: 'ಗ್ರಾಫ್',
    question: 'ಪ್ರಶ್ನೆ',
    info: 'ಗ್ರಾಫ್ ಮಾಹಿತಿ',
    play: 'ಪ್ಲೇ ಮಾಡಿ',
    pause: 'ನಿಲ್ಲಿಸಿ',
    prev: 'ಹಿಂದಿನ ರೀಡಿಂಗ್',
    next: 'ಮುಂದಿನ ರೀಡಿಂಗ್',
    markStart: 'ಆರಂಭ ಗುರುತಿಸಿ',
    markEnd: 'ಅಂತ್ಯ ಗುರುತಿಸಿ',
    replay: 'ಭಾಗವನ್ನು ಮತ್ತೆ ಕೇಳಿ',
    speedNormal: 'ವೇಗ: ಸಾಮಾನ್ಯ',
    speedSlow: 'ವೇಗ: ನಿಧಾನ',
    navLabel: 'ಪುಟಗಳು',
    navStudent: 'ವಿದ್ಯಾರ್ಥಿ',
    navTeacher: 'ಶಿಕ್ಷಕರು',
    language: 'ಭಾಷೆ',
    voiceOn: 'ಆ್ಯಪ್ ಧ್ವನಿ: ಆನ್',
    voiceOff: 'ಆ್ಯಪ್ ಧ್ವನಿ: ಆಫ್ (ಸ್ಕ್ರೀನ್ ರೀಡರ್)',
    welcome: 'ಗ್ರಾಫ್ ಮಾಹಿತಿ ಕೇಳಲು I ಒತ್ತಿ, ನಂತರ ಪ್ಲೇ ಮಾಡಲು Space ಒತ್ತಿ.',
    startHint: 'ಪರದೆ ಕಾಣುತ್ತಿಲ್ಲವೇ? ಯಾವುದೇ ಕೀ ಒತ್ತಿ, ಹೇಗೆ ಪ್ರಾರಂಭಿಸಬೇಕೆಂದು ಆ್ಯಪ್ ಹೇಳುತ್ತದೆ.',
    spokenWelcome: (question) => `ದೃಷ್ಟಿ AI ಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ಧ್ವನಿ ಬಳಸಲು F ಅನ್ನು ಎರಡು ಬಾರಿ ಒತ್ತಿ. F ಅಕ್ಷರಗಳ ಮಧ್ಯದ ಸಾಲಿನಲ್ಲಿ ಎಡಭಾಗದಲ್ಲಿದೆ, ಅದರ ಮೇಲೆ ಚಿಕ್ಕ ಉಬ್ಬು ಗೆರೆ ಇದೆ. ಎಲ್ಲಾ ಕೀಗಳ ಬಗ್ಗೆ ಕೇಳಲು J ಒತ್ತಿ, ಅದರ ಮೇಲೂ ಉಬ್ಬು ಗೆರೆ ಇದೆ. ನಿಮ್ಮ ಪ್ರಶ್ನೆ: ${question} ಗ್ರಾಫ್ ಮಾಹಿತಿಗೆ I, ಗ್ರಾಫ್ ಪ್ಲೇ ಮಾಡಲು Space, ಉತ್ತರಿಸಲು A ಒತ್ತಿ. ನೀವು ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಬಳಸುತ್ತಿದ್ದರೆ, ನನ್ನ ಧ್ವನಿ ಆಫ್ ಮಾಡಲು V ಒತ್ತಿ.`,
    keyNames: { '←': 'ಎಡ ಮತ್ತು ಬಲ ಬಾಣದ ಕೀ', '[': 'ಎಡ ಮತ್ತು ಬಲ ಚೌಕ ಆವರಣ', H: 'Home ಮತ್ತು End' },
    answerHelp: 'ಉತ್ತರದ ಬಾಕ್ಸ್. ನಿಮ್ಮ ಉತ್ತರ ಬರೆದು Enter ಒತ್ತಿ. ಮಾತಿನಲ್ಲಿ ಹೇಳಲು Escape ಒತ್ತಿ, ನಂತರ M ಒತ್ತಿ.',
    draftSays: (text) => `ಇದರಲ್ಲಿ ಹೀಗಿದೆ: ${text}`,
    backAtGraph: 'ಮತ್ತೆ ಗ್ರಾಫ್‌ಗೆ ಬಂದಿದ್ದೀರಿ.',
    noControlName: 'ಈ ಸಾಧನ ಈ ಬಟನ್ ಅನ್ನು ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಓದಲು ಸಾಧ್ಯವಿಲ್ಲ. ಭಾಷೆ ಬದಲಿಸಲು L ಒತ್ತಿ.',
    roles: { button: 'ಬಟನ್', link: 'ಲಿಂಕ್', list: 'ಪಟ್ಟಿ. ಬದಲಿಸಲು ಮೇಲಿನ ಮತ್ತು ಕೆಳಗಿನ ಬಾಣದ ಕೀ ಒತ್ತಿ', box: 'ಬರೆಯುವ ಬಾಕ್ಸ್', ticked: 'ಆಯ್ಕೆಯಾಗಿದೆ', notTicked: 'ಆಯ್ಕೆಯಾಗಿಲ್ಲ', open: 'ತೆರೆದಿದೆ. ಮುಚ್ಚಲು Enter ಒತ್ತಿ', closed: 'ಮುಚ್ಚಿದೆ. ತೆರೆಯಲು Enter ಒತ್ತಿ' },
    playing: 'ಪ್ಲೇ ಆಗುತ್ತಿದೆ.',
    paused: 'ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
    end: 'ಗ್ರಾಫ್ ಮುಗಿಯಿತು.',
    sectionDone: 'ಭಾಗ ಮುಗಿಯಿತು.',
    sectionStart: 'ಭಾಗದ ಆರಂಭ',
    sectionEnd: 'ಭಾಗದ ಅಂತ್ಯ',
    needSection: 'ಮೊದಲು [ ಕೀಯಿಂದ ಆರಂಭವನ್ನು, ನಂತರ ] ಕೀಯಿಂದ ಅಂತ್ಯವನ್ನು ಗುರುತಿಸಿ.',
    slow: 'ನಿಧಾನ ವೇಗ.',
    normal: 'ಸಾಮಾನ್ಯ ವೇಗ.',
    switchedLang: 'ಕನ್ನಡ.',
    noVoice: {
      kn: 'ಇಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ, ಆದ್ದರಿಂದ ಆ್ಯಪ್ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಮಾತನಾಡುತ್ತದೆ. ವಿಂಡೋಸ್‌ನಲ್ಲಿ ಕನ್ನಡಕ್ಕೆ Microsoft Edge ಮತ್ತು ಇಂಟರ್ನೆಟ್ ಬಳಸಿ.',
    },
    replyOnScreen: 'ಉತ್ತರ ಪರದೆಯ ಮೇಲಿದೆ, ಆದರೆ ಈ ಸಾಧನ ಈಗ ಆ ಭಾಷೆಯನ್ನು ಮಾತನಾಡಲು ಸಾಧ್ಯವಿಲ್ಲ. ಭಾಷೆ ಬದಲಿಸಲು L ಒತ್ತಿ.',
    voiceOnMsg: 'ಆ್ಯಪ್ ಧ್ವನಿ ಆನ್ ಆಗಿದೆ.',
    voiceOffMsg: 'ಆ್ಯಪ್ ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ. ನಿಮ್ಮ ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಸಂದೇಶಗಳನ್ನು ಓದುತ್ತದೆ.',
    readings: 'ರೀಡಿಂಗ್‌ಗಳು',
    motionLibrary: '9ನೇ ತರಗತಿ ಚಲನೆ — ಅಭ್ಯಾಸ ಸಂಗ್ರಹ',
    teacherGraphs: 'ಶಿಕ್ಷಕರು ಪ್ರಕಟಿಸಿದ ಗ್ರಾಫ್‌ಗಳು',
    samplesOnly: 'ಚಲನೆಯ ಎಲ್ಲಾ 10 ಅಭ್ಯಾಸ ಗ್ರಾಫ್‌ಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ. ಶಾಲೆಯ ಸರ್ವರ್ ಚಾಲನೆಯಲ್ಲಿದ್ದಾಗ ಶಿಕ್ಷಕರ ಗ್ರಾಫ್‌ಗಳೂ ಕಾಣುತ್ತವೆ.',
    keysTitle: 'ಕೀಬೋರ್ಡ್ ನಿಯಂತ್ರಣಗಳು',
    groupListen: 'ಕೇಳಿ',
    groupSection: 'ಭಾಗ',
    groupSettings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    playerLabel:
      'ಗ್ರಾಫ್ ಪ್ಲೇಯರ್. Space ಪ್ಲೇ ಮಾಡುತ್ತದೆ ಅಥವಾ ನಿಲ್ಲಿಸುತ್ತದೆ. ಎಡ ಮತ್ತು ಬಲ ಬಾಣದ ಕೀಗಳು ರೀಡಿಂಗ್ ಬದಲಿಸುತ್ತವೆ. I ಗ್ರಾಫ್ ಮಾಹಿತಿ ಕೊಡುತ್ತದೆ. A ಉತ್ತರದ ಬಾಕ್ಸ್‌ಗೆ ಹೋಗುತ್ತದೆ.',
    graphPicture: 'ಕಡಿಮೆ ದೃಷ್ಟಿ ಇರುವವರಿಗಾಗಿ ಗ್ರಾಫ್‌ನ ಚಿತ್ರ',
    tutorTitle: 'AI ಧ್ವನಿ ಸಹಾಯಕ',
    tutorIntro: 'ನಿಮ್ಮ ಉತ್ತರವನ್ನು ಹೇಳಿ ಅಥವಾ ಬರೆಯಿರಿ. ನಿಮ್ಮ ತರ್ಕಕ್ಕೆ ಆಧಾರವಾಗಿ ಎರಡು ರೀಡಿಂಗ್ ಮತ್ತು ಏಕಮಾನ ಹೇಳಿ. ಒಂದೊಂದೇ ಸುಳಿವು ನೀಡಿ ಕೊನೆಯ ಸುಳಿವಿನಲ್ಲಿ ವಿವರಿಸುತ್ತೇನೆ. ರೀಡಿಂಗ್ ಅಥವಾ ಕೀ ಬಗ್ಗೆಯೂ ಕೇಳಬಹುದು.',
    askLabel: 'ನಿಮ್ಮ ಉತ್ತರ ಅಥವಾ ಪ್ರಶ್ನೆ',
    answerLabel: 'ನಿಮ್ಮ ಉತ್ತರ',
    send: 'ಕಳುಹಿಸಿ',
    speakAnswer: 'ಮಾತನಾಡಿ',
    stopListening: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
    listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ. ಈಗ ಮಾತನಾಡಿ. (ಮೊದಲ ಬಾರಿ ಬ್ರೌಸರ್ ವಿಳಾಸ ಪಟ್ಟಿಯ ಬಳಿ ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ಕೇಳುತ್ತದೆ: Allow ಆಯ್ಕೆ ಮಾಡಿ.)',
    youSaid: (text) => `ನೀವು ಹೇಳಿದ್ದು: ${text}. ಕಳುಹಿಸಲು Enter ಒತ್ತಿ, ಅಥವಾ ಮೊದಲು ಅದನ್ನು ಸರಿಪಡಿಸಿ.`,
    hint: 'ಸುಳಿವು ಕೊಡಿ',
    contrast: 'ಒಂದೇ ದರದ ರೂಪವನ್ನು ಕೇಳಿ',
    contrastIntro: 'ಒಂದೇ ದರದ ರೂಪ: ಅದೇ ಆರಂಭ ಮತ್ತು ಅದೇ ಅಂತ್ಯ, ಆದರೆ ಇಡೀ ಸಮಯ ಒಂದೇ ದರದಲ್ಲಿ ಬದಲಾಗುತ್ತದೆ. ಇದನ್ನು ನಿಜವಾದ ಗ್ರಾಫ್ ಜೊತೆ ಹೋಲಿಸಿ.',
    contrastDone: 'ಒಂದೇ ದರದ ರೂಪ ಮುಗಿಯಿತು. ನಿಜವಾದ ಗ್ರಾಫ್ ಮತ್ತೆ ಕೇಳಲು Space ಒತ್ತಿ.',
    thinking: 'ಸಹಾಯಕ ಯೋಚಿಸುತ್ತಿದೆ.',
    you: 'ನೀವು',
    tutor: 'ಸಹಾಯಕ',
    correct: 'ಸರಿ!',
    partly: 'ಭಾಗಶಃ ಸರಿ.',
    notYet: 'ನಿಮ್ಮ ತರ್ಕ ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ.',
    hintStages: ['ಕೇಳಿ', 'ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ', 'ರೀಡಿಂಗ್ ಹುಡುಕಿ', 'ವಿವರಣೆ'],
    hintLevel: (n) => `ಬಳಸಿದ ಸುಳಿವುಗಳು: 4 ರಲ್ಲಿ ${n}`,
    emptyAnswer: 'ಮೊದಲು ಉತ್ತರ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ಬರೆಯಿರಿ ಅಥವಾ ಹೇಳಿ, ಇಲ್ಲವೇ ಸುಳಿವು ಕೇಳಿ.',
    tutorDown: 'ಸಹಾಯಕಕ್ಕೆ ಶಾಲೆಯ ಸರ್ವರ್ ಬೇಕು, ಅದು ಈಗ ಚಾಲನೆಯಲ್ಲಿಲ್ಲ. ಗ್ರಾಫ್‌ನ ಧ್ವನಿ ಆದರೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ.',
    micBlocked: 'ಮೈಕ್ರೊಫೋನ್‌ಗೆ ಅನುಮತಿ ಇಲ್ಲ. ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಅನುಮತಿ ಕೊಡಿ (ವಿಳಾಸ ಪಟ್ಟಿಯ ಎಡಭಾಗದ ಚಿಹ್ನೆ), ಅಥವಾ ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ. ಮಾತಿನಿಂದ ಬರೆಯುವುದು Chrome ಅಥವಾ Edge ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ.',
    noMic: 'ಮೈಕ್ರೊಫೋನ್ ಸಿಗಲಿಲ್ಲ. ಒಂದನ್ನು ಜೋಡಿಸಿ, ಅಥವಾ ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ.',
    transcriptionFailed: 'ಧ್ವನಿಯನ್ನು ಬರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸರ್ವರ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    micStuck: 'ಬ್ರೌಸರ್‌ಗೆ ಮೈಕ್ರೊಫೋನ್ ತೆರೆಯಲು ಆಗಲಿಲ್ಲ. ಕಂಪ್ಯೂಟರ್ ಅನ್ನು ರೀಸ್ಟಾರ್ಟ್ ಮಾಡಿ, ನಂತರ F ಅನ್ನು ಎರಡು ಬಾರಿ ಒತ್ತಿ. ಎಲ್ಲಾ ಕೀಗಳು ಈಗಲೂ ಕೆಲಸ ಮಾಡುತ್ತವೆ.',
    listenNetwork: 'ಧ್ವನಿ ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ. “ಧ್ವನಿ ನಿಯಂತ್ರಣಗಳು” ನಲ್ಲಿ ಆಫ್‌ಲೈನ್ ಆಯ್ಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
    listenLanguage: 'ಈ ಬ್ರೌಸರ್ ಈ ಭಾಷೆಯಲ್ಲಿ ಮಾತಿನಿಂದ ಬರೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ.',
    noSpeech: 'ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ.',
    listenFailed: 'ಮಾತಿನಿಂದ ಬರೆಯುವುದು ಕೆಲಸ ಮಾಡಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ.',
    noListen: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತಿನಿಂದ ಬರೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ.',
    privacyGemini: 'ಉತ್ತರದ ಭಾಷೆಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಬೇಕಾದರೆ ಸುಳಿವು ಆಯ್ಕೆ ಮಾಡಲು ಪಠ್ಯವನ್ನು Google Gemini ಗೆ ಕಳುಹಿಸಬಹುದು. ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ನೀಡಬೇಡಿ. ಗ್ರಾಫ್ ಪರಿಶೀಲನೆ ಇಲ್ಲೇ ನಡೆಯುತ್ತದೆ.',
    privacyOffline: 'ಗ್ರಾಫ್ ರೀಡಿಂಗ್ ಮತ್ತು ಸುಳಿವುಗಳನ್ನು ಶಾಲೆಯ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲೇ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ. ನಿಮ್ಮ ಉತ್ತರವನ್ನು ಯಾವುದೇ AI ಸೇವೆಗೆ ಕಳುಹಿಸುವುದಿಲ್ಲ.',
    privacyVoice: 'ಮಾತಿನಿಂದ ಬರೆಯುವಾಗ ಬ್ರೌಸರ್‌ನ ಸೇವೆ ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು Google ಅಥವಾ Microsoft ಗೆ ಕಳುಹಿಸಬಹುದು. ನೀವು ಯಾವಾಗಲೂ ಬರೆದು ಉತ್ತರಿಸಬಹುದು.',
    privacyPilot: 'ಅಧ್ಯಯನಕ್ಕಾಗಿ ನಿಮ್ಮ ಉತ್ತರಗಳು ಮತ್ತು ನೀವು ಒತ್ತುವ ಕೀಗಳನ್ನು ಶಾಲೆಯ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಕೋಡ್ ಜೊತೆ ಉಳಿಸಲಾಗುತ್ತದೆ, ಹೆಸರಿನ ಜೊತೆ ಎಂದಿಗೂ ಇಲ್ಲ.',
    tableOn: 'ಕೋಷ್ಟಕ ಮೋಡ್: ಆನ್',
    tableOff: 'ಕೋಷ್ಟಕ ಮೋಡ್: ಆಫ್',
    readAll: 'ಕೋಷ್ಟಕ ಓದಿ',
    tableOnMsg: 'ಕೋಷ್ಟಕ ಮೋಡ್. ಬಾಣದ ಕೀಗಳು ಪ್ರತಿ ರೀಡಿಂಗ್ ಓದುತ್ತವೆ. Space ಇಡೀ ಕೋಷ್ಟಕವನ್ನು ಓದುತ್ತದೆ.',
    tableOffMsg: 'ಧ್ವನಿ ಮೋಡ್. Space ಗ್ರಾಫ್ ಪ್ಲೇ ಮಾಡುತ್ತದೆ.',
    notInTable: 'ಕೋಷ್ಟಕ ಮೋಡ್‌ನಲ್ಲಿ ಗ್ರಾಫ್‌ನ ಧ್ವನಿ ಆಫ್ ಆಗಿರುತ್ತದೆ.',
    modeFixed: 'ಪೈಲಟ್ ಪ್ರಶ್ನೆಯ ಸಮಯದಲ್ಲಿ ಮೋಡ್ ಬದಲಾಗುವುದಿಲ್ಲ.',
    pilotTitle: 'ಪೈಲಟ್ ಅವಧಿ (ಶಿಕ್ಷಕರು ಅಥವಾ ಸಹಾಯಕರಿಗಾಗಿ)',
    learnerCode: 'ಕಲಿಯುವವರ ಕೋಡ್',
    learnerHint: 'L3 ರಂತಹ ಕೋಡ್. ಹೆಸರು ಎಂದಿಗೂ ಬೇಡ.',
    codeProblems: {
      empty: 'ಮೊದಲು ಕಲಿಯುವವರ ಕೋಡ್ ಬರೆಯಿರಿ.',
      chars: 'ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರ, ಅಂಕಿ, ಸ್ಪೇಸ್ ಮತ್ತು ಡ್ಯಾಶ್ ಮಾತ್ರ ಬಳಸಿ (ಗರಿಷ್ಠ 20).',
      noNumber: 'L3 ರಂತೆ ಅಂಕಿ ಇರುವ ಕೋಡ್ ಬರೆಯಿರಿ. ಹೆಸರು ಎಂದಿಗೂ ಬೇಡ.',
    },
    conditionLabel: 'ವಿಧಾನ',
    condDrishti: 'ದೃಷ್ಟಿ AI (ಗ್ರಾಫ್‌ನ ಧ್ವನಿ ಮತ್ತು AI ಸಹಾಯಕ)',
    condTable: 'ಓದಿ ಹೇಳುವ ಕೋಷ್ಟಕ (ಗ್ರಾಫ್‌ನ ಧ್ವನಿ ಇಲ್ಲ, AI ಸಹಾಯಕ ಇಲ್ಲ)',
    condShort: { drishti: 'ದೃಷ್ಟಿ AI', table: 'ಓದಿ ಹೇಳುವ ಕೋಷ್ಟಕ' },
    coachingLabel: 'ಮಾರ್ಗದರ್ಶನ ಆನ್ (ಅಂತಿಮ ಕಾರ್ಯಕ್ಕೆ ಟಿಕ್ ತೆಗೆಯಿರಿ)',
    coachingShort: (on) => (on ? 'ಮಾರ್ಗದರ್ಶನ ಆನ್' : 'ಮಾರ್ಗದರ್ಶನ ಆಫ್'),
    startPilot: 'ಈ ಪ್ರಶ್ನೆಯ ಸಮಯ ಎಣಿಕೆ ಆರಂಭಿಸಿ',
    pilotOn: 'ಪೈಲಟ್ ಅವಧಿ',
    timing: 'ಸಮಯ ಓಡುತ್ತಿದೆ. ಪ್ರಶ್ನೆ ಮುಗಿಯುವವರೆಗೆ ಗ್ರಾಫ್ ಬದಲಾಗುವುದಿಲ್ಲ.',
    finish: 'ಪ್ರಶ್ನೆ ಮುಗಿಸಿ',
    saveFinal: 'ಅಂತಿಮ ಉತ್ತರ ಉಳಿಸಿ',
    coachingOffIntro: 'ಈ ಪ್ರಶ್ನೆಗೆ ಮಾರ್ಗದರ್ಶನ ಇಲ್ಲ. ನಿಮ್ಮ ಅಂತಿಮ ಉತ್ತರವನ್ನು ಹೇಳಿ ಅಥವಾ ಬರೆಯಿರಿ, ನಂತರ ಉಳಿಸಿ.',
    noCoaching: 'ಈ ಪ್ರಶ್ನೆಗೆ ಮಾರ್ಗದರ್ಶನ ಇಲ್ಲ.',
    emptyFinal: 'ಮೊದಲು ನಿಮ್ಮ ಅಂತಿಮ ಉತ್ತರವನ್ನು ಹೇಳಿ ಅಥವಾ ಬರೆಯಿರಿ.',
    answerSaved: 'ನಿಮ್ಮ ಉತ್ತರ ಉಳಿಸಲಾಗಿದೆ. ಚೆನ್ನಾಗಿ ಮಾಡಿದಿರಿ.',
    pilotSaved: (time) => `ಉಳಿಸಲಾಗಿದೆ. ಸಮಯ: ${time}. ಮುಂದಿನ ಗ್ರಾಫ್ ಆಯ್ಕೆ ಮಾಡಿ ಮತ್ತೆ ಆರಂಭಿಸಿ.`,
    pilotFailed: 'ಶಾಲೆಯ ಸರ್ವರ್ ಅನ್ನು ತಲುಪಲು ಆಗಲಿಲ್ಲ.',
    minutesSeconds: (m, s) => `${m} ನಿಮಿಷ ${s} ಸೆಕೆಂಡ್`,
    seconds: (s) => `${s} ಸೆಕೆಂಡ್`,
    keys: [
      ['Space', 'ಇಡೀ ಗ್ರಾಫ್ ಪ್ಲೇ ಮಾಡಿ ಅಥವಾ ನಿಲ್ಲಿಸಿ'],
      ['I', 'ಗ್ರಾಫ್ ಮಾಹಿತಿ ಕೇಳಿ'],
      ['Q', 'ಪ್ರಶ್ನೆ ಮತ್ತೆ ಕೇಳಿ'],
      ['N', 'ಮುಂದಿನ ಗ್ರಾಫ್'],
      ['← →', 'ಹಿಂದಿನ ಅಥವಾ ಮುಂದಿನ ರೀಡಿಂಗ್'],
      ['Home / End', 'ಮೊದಲ ಅಥವಾ ಕೊನೆಯ ರೀಡಿಂಗ್'],
      ['[ ಮತ್ತು ]', 'ಭಾಗದ ಆರಂಭ ಮತ್ತು ಅಂತ್ಯ ಗುರುತಿಸಿ'],
      ['R', 'ಗುರುತಿಸಿದ ಭಾಗವನ್ನು ಮತ್ತೆ ಕೇಳಿ'],
      ['S', 'ಸಾಮಾನ್ಯ ಅಥವಾ ನಿಧಾನ ವೇಗ'],
      ['L', 'ಮುಂದಿನ ಭಾಷೆ: ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ, ಕನ್ನಡ'],
      ['V', 'ಆ್ಯಪ್ ಧ್ವನಿ ಆನ್ ಅಥವಾ ಆಫ್ (ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಜೊತೆ ಆಫ್ ಇಡಿ)'],
      ['T', 'ಕೋಷ್ಟಕ ಮೋಡ್: ಗ್ರಾಫ್‌ನ ಧ್ವನಿ ಇಲ್ಲದೆ ರೀಡಿಂಗ್‌ಗಳನ್ನು ಕೋಷ್ಟಕವಾಗಿ ಕೇಳಿ'],
      ['A', 'ಉತ್ತರದ ಬಾಕ್ಸ್‌ಗೆ ಹೋಗಿ (Escape ಒತ್ತಿದರೆ ಗ್ರಾಫ್‌ಗೆ ಮರಳುತ್ತೀರಿ)'],
      ['M', 'ನಿಮ್ಮ ಉತ್ತರ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ (ನಿಲ್ಲಿಸಲು ಮತ್ತೆ ಒತ್ತಿ)'],
      ['H', 'ಸಹಾಯಕನಿಂದ ಸುಳಿವು ಕೇಳಿ'],
      ['C', 'ಸಹಾಯಕ ಸೂಚಿಸಿದಾಗ, ಹೋಲಿಸಲು ಒಂದೇ ದರದ ರೂಪವನ್ನು ಕೇಳಿ'],
      ['F', 'ಕೀಗಳ ಬದಲು ನಿಮ್ಮ ಧ್ವನಿಯಿಂದ ನಿಯಂತ್ರಿಸಿ'],
      ['J', 'ಎಲ್ಲಾ ಕೀಗಳ ಬಗ್ಗೆ ಕೇಳಿ'],
    ],
  },
}

// A phone has no keys to press, so there these messages name the buttons instead.
export const TOUCH = {
  en: {
    welcome: 'Tap Graph info to hear about the graph, then tap Play.',
    startHint: 'Cannot see the screen? Tap an empty place, and the app will tell you how to start.',
    spokenWelcome: (question) => `Welcome to Drishti AI. Here you can listen to a graph and answer a question about it. The question is: ${question} To find the buttons without seeing them, turn on your phone's screen reader. It is called TalkBack or VoiceOver. Then turn my voice off with the App voice button.`,
    answerHelp: 'Answer box. Type or speak your answer, then use the Send button.',
    replyOnScreen: 'The reply is on the screen, but this device cannot speak that language now. You can change the language at the top.',
    youSaid: (text) => `You said: ${text}. Tap Send, or correct it first.`,
    contrastDone: 'End of the steady version. Tap Play to hear the real graph again.',
    tableOnMsg: 'Table mode. The Next and Previous buttons read each reading. The first button reads the whole table.',
    tableOffMsg: 'Sound mode. Tap Play to hear the graph.',
  },
  hi: {
    welcome: 'ग्राफ़ के बारे में सुनने के लिए “ग्राफ़ जानकारी” पर टैप करें, फिर “चलाएँ” पर।',
    startHint: 'स्क्रीन नहीं देख सकते? किसी खाली जगह पर टैप कीजिए, ऐप बताएगा कि शुरुआत कैसे करें।',
    spokenWelcome: (question) => `दृष्टि AI में आपका स्वागत है। यहाँ आप ग्राफ़ सुनकर उसके बारे में सवाल का उत्तर दे सकते हैं। सवाल है: ${question} बिना देखे बटन ढूँढने के लिए फ़ोन का स्क्रीन रीडर चालू कीजिए। उसका नाम TalkBack या VoiceOver है। फिर ऐप की आवाज़ वाले बटन से मेरी आवाज़ बंद कीजिए।`,
    answerHelp: 'उत्तर वाला बॉक्स। अपना उत्तर लिखिए या बोलिए, फिर “भेजें” बटन दबाइए।',
    replyOnScreen: 'जवाब स्क्रीन पर है, पर यह डिवाइस अभी यह भाषा नहीं बोल सकता। भाषा ऊपर से बदल सकते हैं।',
    youSaid: (text) => `आपने कहा: ${text}। “भेजें” पर टैप कीजिए, या पहले उसे ठीक कीजिए।`,
    contrastDone: 'एक-सी दर वाला रूप समाप्त। असली ग्राफ़ फिर से सुनने के लिए “चलाएँ” पर टैप कीजिए।',
    tableOnMsg: 'तालिका मोड। अगली और पिछली रीडिंग के बटन हर रीडिंग पढ़ते हैं। पहला बटन पूरी तालिका पढ़ता है।',
    tableOffMsg: 'आवाज़ मोड। ग्राफ़ सुनने के लिए “चलाएँ” पर टैप कीजिए।',
  },
  kn: {
    welcome: 'ಗ್ರಾಫ್ ಬಗ್ಗೆ ಕೇಳಲು “ಗ್ರಾಫ್ ಮಾಹಿತಿ” ಟ್ಯಾಪ್ ಮಾಡಿ, ನಂತರ “ಪ್ಲೇ ಮಾಡಿ” ಟ್ಯಾಪ್ ಮಾಡಿ.',
    startHint: 'ಪರದೆ ಕಾಣುತ್ತಿಲ್ಲವೇ? ಖಾಲಿ ಜಾಗದಲ್ಲಿ ಟ್ಯಾಪ್ ಮಾಡಿ, ಹೇಗೆ ಪ್ರಾರಂಭಿಸಬೇಕೆಂದು ಆ್ಯಪ್ ಹೇಳುತ್ತದೆ.',
    spokenWelcome: (question) => `ದೃಷ್ಟಿ AI ಗೆ ಸ್ವಾಗತ. ಇಲ್ಲಿ ನೀವು ಗ್ರಾಫ್ ಕೇಳಿ, ಅದರ ಬಗ್ಗೆ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಬಹುದು. ಪ್ರಶ್ನೆ: ${question} ನೋಡದೆ ಬಟನ್‌ಗಳನ್ನು ಹುಡುಕಲು, ಫೋನ್‌ನ ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಆನ್ ಮಾಡಿ. ಅದರ ಹೆಸರು TalkBack ಅಥವಾ VoiceOver. ನಂತರ ಆ್ಯಪ್ ಧ್ವನಿ ಬಟನ್‌ನಿಂದ ನನ್ನ ಧ್ವನಿ ಆಫ್ ಮಾಡಿ.`,
    answerHelp: 'ಉತ್ತರದ ಬಾಕ್ಸ್. ನಿಮ್ಮ ಉತ್ತರ ಬರೆಯಿರಿ ಅಥವಾ ಹೇಳಿ, ನಂತರ “ಕಳುಹಿಸಿ” ಬಟನ್ ಒತ್ತಿ.',
    replyOnScreen: 'ಉತ್ತರ ಪರದೆಯ ಮೇಲಿದೆ, ಆದರೆ ಈ ಸಾಧನ ಈಗ ಆ ಭಾಷೆಯನ್ನು ಮಾತನಾಡಲು ಸಾಧ್ಯವಿಲ್ಲ. ಭಾಷೆಯನ್ನು ಮೇಲ್ಭಾಗದಲ್ಲಿ ಬದಲಿಸಬಹುದು.',
    youSaid: (text) => `ನೀವು ಹೇಳಿದ್ದು: ${text}. “ಕಳುಹಿಸಿ” ಟ್ಯಾಪ್ ಮಾಡಿ, ಅಥವಾ ಮೊದಲು ಅದನ್ನು ಸರಿಪಡಿಸಿ.`,
    contrastDone: 'ಒಂದೇ ದರದ ರೂಪ ಮುಗಿಯಿತು. ನಿಜವಾದ ಗ್ರಾಫ್ ಮತ್ತೆ ಕೇಳಲು “ಪ್ಲೇ ಮಾಡಿ” ಟ್ಯಾಪ್ ಮಾಡಿ.',
    tableOnMsg: 'ಕೋಷ್ಟಕ ಮೋಡ್. ಮುಂದಿನ ಮತ್ತು ಹಿಂದಿನ ರೀಡಿಂಗ್ ಬಟನ್‌ಗಳು ಪ್ರತಿ ರೀಡಿಂಗ್ ಓದುತ್ತವೆ. ಮೊದಲ ಬಟನ್ ಇಡೀ ಕೋಷ್ಟಕವನ್ನು ಓದುತ್ತದೆ.',
    tableOffMsg: 'ಧ್ವನಿ ಮೋಡ್. ಗ್ರಾಫ್ ಕೇಳಲು “ಪ್ಲೇ ಮಾಡಿ” ಟ್ಯಾಪ್ ಮಾಡಿ.',
  },
}

// The same question App.css asks before it hides the key names on the buttons.
if (globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches) {
  for (const { code } of LANGUAGES) Object.assign(UI[code], TOUCH[code])
}
