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
    playerLabel:
      'Graph player. Space plays or pauses. Left and right arrows step through readings. I gives graph information.',
    graphPicture: 'Picture of the graph for low-vision users',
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
    playerLabel:
      'ग्राफ़ प्लेयर। Space से चलाएँ या रोकें। बाएँ और दाएँ तीर से रीडिंग बदलें। I से ग्राफ़ की जानकारी।',
    graphPicture: 'कम दृष्टि वाले उपयोगकर्ताओं के लिए ग्राफ़ का चित्र',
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
    ],
  },
}
