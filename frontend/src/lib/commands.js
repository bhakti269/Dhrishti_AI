const wake = /^(?:(?:hey|hi|hello|okay),?\s+(?:dhrishti|drishti ai|dristhi|dristi|drishti|drishtee)|(?:हे|हाय|हेलो)\s*दृष्टि|(?:ಹೇ|ಹಾಯ್|ಹಲೋ)\s*ದೃಷ್ಟಿ)(?=$|[\s,.!?])[,\s.!?]*/iu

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

export function command(text, active) {
  const input = text.trim().replace(/[.?!।]+$/u, '')
  const prefix = input.match(wake)
  if (!prefix && !active) return null
  const body = input.slice(prefix?.[0].length || 0).trim()
  const found = { wake: Boolean(prefix), value: undefined }
  const spoken = fold(body)
  const known = ACTIONS.get(spoken)
  if (known) return { ...found, action: known }
  const lesson = lessonNumber(spoken)
  if (lesson) return { ...found, action: `open lesson ${lesson}` }
  // Words after "answer" only fill the answer box; sending is its own command.
  const draft = body.match(/^(?:answer|type|ask|my answer is)\s+(.+)/i)
    ?? body.match(/^(?:(?:मेरा\s+)?(?:उत्तर|जवाब)|सवाल|(?:ನನ್ನ\s+)?ಉತ್ತರ|ಪ್ರಶ್ನೆ)\s+(.+)/u)
  return { ...found, action: draft ? 'draft' : body.toLowerCase() || 'wake', value: draft?.[1] }
}

const list = (lang) => Object.values(PHRASES[lang]).map(([phrase]) => phrase).join(', ')
export const HELP = {
  en: 'Say keyboard shortcuts, focus player, repeat, read feedback, play, pause, describe graph, repeat question, first, next, previous, last, mark start, mark end, replay section, slow speed, normal speed, table mode, sound mode, voice on, voice off, English, Hindi, Kannada, list lessons, open lesson two, next lesson, previous lesson, start practice, skip practice, read instructions, try step, next step, previous step, finish practice, exit practice, hint, compare, dictate answer, read answer, clear answer, submit answer, save final answer, close assistant or stop listening. Say answer followed by your words to draft a response.',
  hi: `आप ये कह सकते हैं: ${list('hi')}। कोई पाठ खोलने के लिए “पाठ दो” कहिए। उत्तर लिखवाने के लिए “उत्तर” कहकर अपनी बात बोलिए।`,
  kn: `ನೀವು ಹೀಗೆ ಹೇಳಬಹುದು: ${list('kn')}. ಪಾಠ ತೆರೆಯಲು “ಪಾಠ ಎರಡು” ಎಂದು ಹೇಳಿ. ಉತ್ತರ ಬರೆಸಲು “ಉತ್ತರ” ಎಂದು ಹೇಳಿ ನಿಮ್ಮ ಮಾತು ಹೇಳಿ.`,
}
