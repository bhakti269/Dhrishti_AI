import { withoutWake } from './commands.js'

export const GUIDE = {
  en: {
    start: 'Start voice lesson',
    intro: 'Allow the microphone, then hand over the headphones. Drishti will check the sound and guide you by voice. Questions send automatically. The mic stays on during replies.',
    help: 'Say “list lessons”, “walk me through this graph”, “give me a hint” or “I’m ready to answer”. Say “pause” to interrupt or “stop listening” to finish.',
    ready: 'Say your answer now. I’ll read it back before you submit it.',
    review: 'Say “submit answer”, “try again” or “clear answer”.',
    complete: 'Lesson complete. Say “next lesson” or “list lessons”.',
    retry: 'Say “give me a hint” or “I’m ready to answer” to try again.',
    progress: n => `Lessons completed this session: ${n}.`,
    choose: 'Say “open lesson” and its number.',
    more: 'Say “more lessons” to hear more.',
    back: 'Say “previous page” to go back.',
    cancel: 'Dictation canceled.',
  },
  hi: {
    start: 'आवाज़ से पाठ शुरू करें',
    intro: 'माइक की अनुमति दें। दृष्टि आवाज़ जाँचकर पाठ शुरू करेगी। सवाल अपने आप भेजे जाते हैं। जवाब के दौरान भी माइक चालू रहता है।',
    help: '“पाठ सूची”, “ग्राफ़ समझाओ”, “संकेत दो” या “मैं जवाब देना चाहता हूँ” कहें। बीच में “रुको” या बंद करने के लिए “सुनना बंद करो” कहें।',
    ready: 'अब उत्तर बोलिए। भेजने से पहले मैं इसे पढ़कर सुनाऊँगा।',
    review: '“उत्तर भेजो”, “फिर से बोलूँगा” या “उत्तर मिटाओ” कहें।',
    complete: 'पाठ पूरा हुआ। “अगला पाठ” या “पाठ सूची” कहें।',
    retry: '“संकेत दो” या “मैं जवाब देना चाहता हूँ” कहें।',
    progress: n => `इस बार पूरे किए गए पाठों की संख्या ${n} है।`,
    choose: '“पाठ” और उसकी संख्या बोलिए।',
    more: '“और पाठ” कहें।',
    back: '“पिछला पन्ना” कहें।',
    cancel: 'बोलकर लिखना रद्द किया।',
  },
  kn: {
    start: 'ಧ್ವನಿಯಿಂದ ಪಾಠ ಆರಂಭಿಸಿ',
    intro: 'ಮೈಕ್‌ಗೆ ಅನುಮತಿ ನೀಡಿ. ದೃಷ್ಟಿ ಧ್ವನಿ ಪರಿಶೀಲಿಸಿ ಪಾಠ ಆರಂಭಿಸುತ್ತದೆ. ಪ್ರಶ್ನೆಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಉತ್ತರಿಸುವಾಗಲೂ ಮೈಕ್ ಆನ್ ಇರುತ್ತದೆ.',
    help: '“ಪಾಠ ಪಟ್ಟಿ”, “ಗ್ರಾಫ್ ವಿವರಿಸಿ”, “ಸುಳಿವು ಕೊಡಿ” ಅಥವಾ “ಉತ್ತರ ಹೇಳುತ್ತೇನೆ” ಎನ್ನಿ. ಮಧ್ಯದಲ್ಲಿ “ನಿಲ್ಲಿಸಿ” ಅಥವಾ ಮುಗಿಸಲು “ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ” ಎನ್ನಿ.',
    ready: 'ಈಗ ನಿಮ್ಮ ಉತ್ತರ ಹೇಳಿ. ಕಳುಹಿಸುವ ಮೊದಲು ಓದಿ ಹೇಳುತ್ತೇನೆ.',
    review: '“ಉತ್ತರ ಕಳುಹಿಸಿ”, “ಮತ್ತೆ ಹೇಳುತ್ತೇನೆ” ಅಥವಾ “ಉತ್ತರ ಅಳಿಸಿ” ಎನ್ನಿ.',
    complete: 'ಪಾಠ ಮುಗಿದಿದೆ. “ಮುಂದಿನ ಪಾಠ” ಅಥವಾ “ಪಾಠ ಪಟ್ಟಿ” ಎನ್ನಿ.',
    retry: '“ಸುಳಿವು ಕೊಡಿ” ಅಥವಾ “ಉತ್ತರ ಹೇಳುತ್ತೇನೆ” ಎನ್ನಿ.',
    progress: n => `ಈ ಬಾರಿ ಮುಗಿಸಿದ ಪಾಠಗಳ ಸಂಖ್ಯೆ ${n}.`,
    choose: '“ಪಾಠ” ಮತ್ತು ಅದರ ಸಂಖ್ಯೆ ಹೇಳಿ.',
    more: '“ಇನ್ನಷ್ಟು ಪಾಠಗಳು” ಎನ್ನಿ.',
    back: '“ಹಿಂದಿನ ಪುಟ” ಎನ್ನಿ.',
    cancel: 'ಉತ್ತರ ದಾಖಲಿಸುವುದನ್ನು ರದ್ದು ಮಾಡಲಾಗಿದೆ.',
  },
}

// Submission and deletion require an explicit phrase, never a model guess.
export function lessonCommand(text) {
  const s = withoutWake(text).toLowerCase().replace(/’/g, "'").replace(/[.!?।]+$/u, '').trim()
  if (/^(?:voice on|turn on (?:app )?voice|speak out loud|आवाज़ चालू करो|ಧ್ವನಿ ಆನ್ ಮಾಡಿ)$/.test(s)) return 'speak'
  if (/^(?:i(?:'m| am) ready to answer|i want to answer|let me answer|record my answer|dictate answer|मैं जवाब देना चाहत[ाी] हूँ|ಉತ್ತರ ಹೇಳುತ್ತೇನೆ)$/.test(s)) return 'capture'
  if (/^(?:try again|change my answer|record again|फिर से बोलूँगा|ಮತ್ತೆ ಹೇಳುತ್ತೇನೆ)$/.test(s)) return 'retry'
  if (/^(?:submit (?:my |the )?answer|send my answer|उत्तर भेजो|ಉತ್ತರ ಕಳುಹಿಸಿ)$/.test(s)) return 'submit'
  if (/^(?:clear (?:my )?answer|उत्तर मिटाओ|ಉತ್ತರ ಅಳಿಸಿ)$/.test(s)) return 'clear'
  if (/^(?:cancel|cancel dictation|रद्द करो|ರದ್ದು ಮಾಡಿ)$/.test(s)) return 'cancel'
  if (/^(?:what(?:'s| is) next|what can i say|what (?:can|should) i do(?: next)?|where am i in the lesson|help|मदद|ಸಹಾಯ)$/.test(s)) return 'help'
  if (/^(?:(?:read |show |tell me )?(?:my )?progress|how am i doing|मेरी प्रगति|ನನ್ನ ಪ್ರಗತಿ)$/.test(s)) return 'progress'
  if (/^(?:list lessons|what lessons are available|show me the lessons|choose a lesson|पाठ सूची|ಪಾಠ ಪಟ್ಟಿ)$/.test(s)) return 'list'
  if (/^(?:more lessons|next page|और पाठ|ಇನ್ನಷ್ಟು ಪಾಠಗಳು)$/.test(s)) return 'more'
  if (/^(?:previous page|पिछला पन्ना|ಹಿಂದಿನ ಪುಟ)$/.test(s)) return 'back'
  if (['ग्राफ़ समझाओ','ಗ್ರಾಫ್ ವಿವರಿಸಿ'].includes(s)) return 'guide'
  return null
}

export function lessonPage(lessons, page, lang) {
  const guide = GUIDE[lang]
  const start = page * 3
  const titles = lessons.slice(start, start + 3).map((g, i) => `${start + i + 1}. ${g.title[lang] || g.title.en}.`)
  return [...titles, guide.choose, start + 3 < lessons.length && guide.more, start > 0 && guide.back].filter(Boolean).join(' ')
}

export const lessonKey = graph => JSON.stringify([graph.id, graph.revision ?? null])
