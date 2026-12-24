// Everything the app says or shows, in English and Hindi.

const UNIT_WORDS = {
  minutes: { en: ['minute', 'minutes'], hi: 'मिनट' },
  seconds: { en: ['second', 'seconds'], hi: 'सेकंड' },
  hours: { en: ['hour', 'hours'], hi: 'घंटे' },
  km: { en: ['kilometre', 'kilometres'], hi: 'किलोमीटर' },
  m: { en: ['metre', 'metres'], hi: 'मीटर' },
}

function formatNumber(n) {
  return String(Math.round(n * 100) / 100)
}

export function unitWord(unit, value, lang) {
  const words = UNIT_WORDS[unit]
  if (!words) return unit
  if (lang === 'hi') return words.hi
  return value === 1 ? words.en[0] : words.en[1]
}

export function unitName(unit, lang) {
  const words = UNIT_WORDS[unit]
  if (!words) return unit
  return lang === 'hi' ? words.hi : words.en[1]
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
      `${n} रीडिंग हैं। ज़्यादा ${ya.label.hi} का मतलब ऊँचा सुर।`
    )
  }
  return (
    `${graph.title.en}. ` +
    `Across: ${xa.label.en}, in ${unitName(xa.unit, 'en')}, from ${xa.min} to ${xa.max}. ` +
    `Up: ${ya.label.en}, in ${unitName(ya.unit, 'en')}, from ${ya.min} to ${ya.max}. ` +
    `${n} readings. Higher ${ya.label.en.toLowerCase()} makes a higher note.`
  )
}

// Table mode reads every reading in one go, like a spoken data table.
export function describeTable(graph, lang) {
  const rows = graph.points.map((p) => describePoint(p, graph, lang))
  if (lang === 'hi') return `${graph.x_axis.label.hi} और ${graph.y_axis.label.hi}: ${rows.join('। ')}।`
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
    language: 'भाषा: हिन्दी',
    voiceOn: 'App voice: on',
    voiceOff: 'App voice: off (screen reader)',
    welcome: 'Press I to hear the graph information, then Space to play.',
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
    noHindiVoice: 'This device has no Hindi voice, so the app speaks English. Text is still shown in Hindi.',
    voiceOnMsg: 'App voice on.',
    voiceOffMsg: 'App voice off. Your screen reader will read the messages.',
    readings: 'readings',
    samplesOnly: 'Showing the two built-in sample graphs. Graphs from your teacher appear when the school server is running.',
    keysTitle: 'Keyboard controls',
    groupListen: 'Listen',
    groupSection: 'Section',
    groupSettings: 'Settings',
    playerLabel:
      'Graph player. Space plays or pauses. Left and right arrows step through readings. I gives graph information. A goes to the answer box.',
    graphPicture: 'Picture of the graph for low-vision users',
    tutorTitle: 'AI Voice Assistant',
    tutorIntro: 'Speak or type your answer, and I will guide you one hint at a time. You can also ask me for one reading, or how a key works. I will not tell you the answer to the question.',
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
    hintLevel: (n) => `Hints used: ${n} of 4`,
    emptyAnswer: 'Type or speak an answer or a question first, or ask for a hint.',
    tutorDown: 'The assistant needs the school server, and it is not running. The sound still works.',
    micBlocked: 'The microphone is blocked. Allow it in the browser (the icon at the left of the address bar), or type your answer. Voice typing works in Chrome or Edge.',
    noMic: 'No microphone was found. Plug one in, or type your answer.',
    listenNetwork: 'Voice typing could not reach the speech service. It needs the internet and Chrome or Edge. Please type your answer.',
    listenLanguage: 'This browser cannot do voice typing in this language. Please type your answer.',
    noSpeech: 'I did not hear anything. Try again, or type your answer.',
    listenFailed: 'Voice typing did not work. Please type your answer.',
    noListen: 'This browser cannot do voice typing. Please type your answer.',
    privacyGemini: 'What you say or type (never your name) is sent as text to Google Gemini to choose the next hint.',
    privacyOffline: 'The assistant is using fixed hints. Your answer is not sent to any AI service.',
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
    keys: [
      ['Space', 'Play or pause the whole graph'],
      ['I', 'Hear the graph information'],
      ['← →', 'Step to the previous or next reading'],
      ['Home / End', 'First or last reading'],
      ['[ and ]', 'Mark the start and end of a section'],
      ['R', 'Replay the marked section'],
      ['S', 'Normal or slow speed'],
      ['L', 'English or Hindi'],
      ['V', 'App voice on or off (use off with a screen reader)'],
      ['T', 'Table mode: hear the readings as a table, without the sound graph'],
      ['A', 'Go to the answer box (Escape comes back to the graph)'],
      ['M', 'Speak your answer or question (press again to stop)'],
      ['H', 'Ask the assistant for a hint'],
      ['C', 'Hear a steady version to compare, when the assistant offers it'],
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
    language: 'Language: English',
    voiceOn: 'ऐप की आवाज़: चालू',
    voiceOff: 'ऐप की आवाज़: बंद (स्क्रीन रीडर)',
    welcome: 'ग्राफ़ की जानकारी के लिए I दबाएँ, फिर चलाने के लिए Space दबाएँ।',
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
    noHindiVoice: 'इस डिवाइस पर हिन्दी आवाज़ नहीं है, इसलिए ऐप अंग्रेज़ी में बोलेगा।',
    voiceOnMsg: 'ऐप की आवाज़ चालू।',
    voiceOffMsg: 'ऐप की आवाज़ बंद। आपका स्क्रीन रीडर संदेश पढ़ेगा।',
    readings: 'रीडिंग',
    samplesOnly: 'दो नमूना ग्राफ़ दिखाए जा रहे हैं। स्कूल का सर्वर चलने पर आपके शिक्षक के ग्राफ़ भी दिखेंगे।',
    keysTitle: 'कीबोर्ड नियंत्रण',
    groupListen: 'सुनें',
    groupSection: 'हिस्सा',
    groupSettings: 'सेटिंग',
    playerLabel:
      'ग्राफ़ प्लेयर। Space से चलाएँ या रोकें। बाएँ और दाएँ तीर से रीडिंग बदलें। I से ग्राफ़ की जानकारी। A से उत्तर वाला बॉक्स।',
    graphPicture: 'कम दृष्टि वाले उपयोगकर्ताओं के लिए ग्राफ़ का चित्र',
    tutorTitle: 'AI वॉइस असिस्टेंट',
    tutorIntro: 'अपना उत्तर बोलिए या लिखिए, मैं एक-एक कदम पर संकेत दूँगा। आप एक रीडिंग भी पूछ सकते हैं, या यह कि कौन सी कुंजी क्या करती है। प्रश्न का उत्तर मैं नहीं बताऊँगा।',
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
    hintLevel: (n) => `इस्तेमाल किए संकेत: 4 में से ${n}`,
    emptyAnswer: 'पहले उत्तर या सवाल लिखिए या बोलिए, या संकेत माँगिए।',
    tutorDown: 'असिस्टेंट के लिए स्कूल का सर्वर चाहिए, जो अभी नहीं चल रहा। आवाज़ फिर भी काम करती है।',
    micBlocked: 'माइक्रोफ़ोन बंद है। ब्राउज़र में अनुमति दीजिए (पता-पट्टी के बाईं ओर का निशान), या उत्तर लिखिए। बोलकर लिखना Chrome या Edge में काम करता है।',
    noMic: 'कोई माइक्रोफ़ोन नहीं मिला। माइक्रोफ़ोन लगाइए, या उत्तर लिखिए।',
    listenNetwork: 'बोलकर लिखने की सेवा तक नहीं पहुँच सके। इसके लिए इंटरनेट और Chrome या Edge चाहिए। कृपया उत्तर लिखिए।',
    listenLanguage: 'यह ब्राउज़र इस भाषा में बोलकर लिखना नहीं कर सकता। कृपया उत्तर लिखिए।',
    noSpeech: 'कुछ सुनाई नहीं दिया। फिर से कोशिश कीजिए, या उत्तर लिखिए।',
    listenFailed: 'बोलकर लिखना काम नहीं किया। कृपया उत्तर लिखिए।',
    noListen: 'यह ब्राउज़र बोलकर लिखना नहीं कर सकता। कृपया उत्तर लिखिए।',
    privacyGemini: 'अगला संकेत चुनने के लिए आपकी बात लिखित रूप में (आपका नाम कभी नहीं) Google Gemini को भेजी जाती है।',
    privacyOffline: 'असिस्टेंट तय संकेतों का उपयोग कर रहा है। आपका उत्तर किसी AI सेवा को नहीं भेजा जाता।',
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
    keys: [
      ['Space', 'पूरा ग्राफ़ चलाएँ या रोकें'],
      ['I', 'ग्राफ़ की जानकारी सुनें'],
      ['← →', 'पिछली या अगली रीडिंग'],
      ['Home / End', 'पहली या आख़िरी रीडिंग'],
      ['[ और ]', 'हिस्से की शुरुआत और अंत चिह्नित करें'],
      ['R', 'चिह्नित हिस्सा दोबारा सुनें'],
      ['S', 'सामान्य या धीमी गति'],
      ['L', 'अंग्रेज़ी या हिन्दी'],
      ['V', 'ऐप की आवाज़ चालू या बंद (स्क्रीन रीडर के साथ बंद रखें)'],
      ['T', 'तालिका मोड: ग्राफ़ की आवाज़ के बिना रीडिंग तालिका के रूप में सुनें'],
      ['A', 'उत्तर वाले बॉक्स पर जाएँ (Escape से ग्राफ़ पर वापस)'],
      ['M', 'अपना उत्तर या सवाल बोलिए (रोकने के लिए फिर दबाएँ)'],
      ['H', 'असिस्टेंट से संकेत माँगें'],
      ['C', 'तुलना के लिए एक-सी दर वाला रूप सुनें, जब असिस्टेंट सुझाए'],
    ],
  },
}
