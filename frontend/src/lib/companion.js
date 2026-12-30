import { withoutWake } from './commands.js'
import { simpleIntro } from './followUp.js'

const prompts = {
  en: {
    welcome: 'Hi, I’m Drishti. We can learn together just by talking. Say “stop listening” to end our chat. Can you hear me comfortably?',
    check: 'How does this sound? You can ask me to speak slower or faster.',
    volume: 'Please ask your helper to check the volume or headphones. Can you hear me now?',
    background: 'Have you used a graph before?',
    basics: 'A graph pairs two measurements so we can see how they change together.',
    invite: 'Would you like me to walk you through it?',
    explore: 'Take your time. Ask me a question or say “play the graph” whenever you’re ready.',
    reader: 'Your screen reader controls the speaking speed.',
    pace: 'I’ll use this speed for our conversation.',
  },
  hi: {
    welcome: 'नमस्ते, मैं दृष्टि हूँ। हम बात करके सीखेंगे। बातचीत खत्म करने के लिए “सुनना बंद करो” कहिए। क्या मेरी आवाज़ आराम से सुनाई दे रही है?',
    check: 'अब कैसा लग रहा है? आप मुझे धीरे या तेज़ बोलने को कह सकते हैं।',
    volume: 'किसी से आवाज़ या हेडफ़ोन जाँचने को कहिए। अब सुनाई दे रहा है?',
    background: 'क्या आपने पहले कभी ग्राफ़ पढ़ा है?',
    basics: 'ग्राफ़ दो मापों को जोड़कर दिखाता है कि वे साथ कैसे बदलते हैं।',
    invite: 'क्या मैं इसे धीरे-धीरे समझाऊँ?',
    explore: 'आराम से सोचिए। जब तैयार हों, सवाल पूछिए या कहिए “ग्राफ़ चलाओ”।',
    reader: 'बोलने की गति आपका स्क्रीन रीडर तय करता है।',
    pace: 'अब मैं इसी गति से बोलूँगी।',
  },
  kn: {
    welcome: 'ನಮಸ್ಕಾರ, ನಾನು ದೃಷ್ಟಿ. ನಾವು ಮಾತನಾಡುತ್ತಾ ಕಲಿಯೋಣ. ಮುಗಿಸಲು “ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ” ಎನ್ನಿ. ನನ್ನ ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸುತ್ತಿದೆಯೇ?',
    check: 'ಈಗ ಹೇಗಿದೆ? ನಿಧಾನವಾಗಿ ಅಥವಾ ವೇಗವಾಗಿ ಮಾತನಾಡಲು ಕೇಳಬಹುದು.',
    volume: 'ಧ್ವನಿ ಅಥವಾ ಹೆಡ್‌ಫೋನ್ ಪರೀಕ್ಷಿಸಲು ಸಹಾಯ ಕೇಳಿ. ಈಗ ಕೇಳಿಸುತ್ತಿದೆಯೇ?',
    background: 'ನೀವು ಮೊದಲು ಗ್ರಾಫ್ ಬಳಸಿದ್ದೀರಾ?',
    basics: 'ಎರಡು ಅಳತೆಗಳು ಒಟ್ಟಿಗೆ ಹೇಗೆ ಬದಲಾಗುತ್ತವೆ ಎಂಬುದನ್ನು ಗ್ರಾಫ್ ತೋರಿಸುತ್ತದೆ.',
    invite: 'ಇದನ್ನು ಹಂತ ಹಂತವಾಗಿ ವಿವರಿಸಲೇ?',
    explore: 'ಸಮಯ ತೆಗೆದುಕೊಳ್ಳಿ. ಸಿದ್ಧವಾದಾಗ ಪ್ರಶ್ನೆ ಕೇಳಿ ಅಥವಾ “ಗ್ರಾಫ್ ನುಡಿಸು” ಎನ್ನಿ.',
    reader: 'ನಿಮ್ಮ ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಮಾತಿನ ವೇಗವನ್ನು ನಿಯಂತ್ರಿಸುತ್ತದೆ.',
    pace: 'ಇದೇ ವೇಗದಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ.',
  },
}

export function companionPrompt(key, graph, lang, inTable) {
  const p = prompts[lang]
  if (key === 'background') return [graph.title[lang] || graph.title.en, p.background].join('. ')
  if (key === 'basics') return [p.basics, simpleIntro(graph, lang, inTable)].join(' ')
  if (key === 'invite') return [graph.question[lang] || graph.question.en, p.invite].join(' ')
  return p[key]
}

const yes = /^(?:yes|yeah|yep|sure|okay|ok|fine|good|perfect|better|sounds good|go ahead|please do|i have|i can hear you|हाँ|हां|जी|ठीक है|सुनाई दे रहा है|ಹೌದು|ಸರಿ|ಕೇಳಿಸುತ್ತಿದೆ)(?: (?:please|i have|i can|i can hear you|clearly|now|that's fine|that's good|that's better|it is|a little|बिल्कुल|जी))?$/
const no = /^(?:no|nope|not really|not yet|never|i haven't|i have not|नहीं|नही|ಇಲ್ಲ)$/
const beginner = /^(?:i(?:'m| am) new(?: to (?:this|graphs))?|i (?:don't|do not) (?:even )?(?:know|understand)(?: what a graph is| graphs| this)?|what is a graph|i(?:'ve| have) never (?:used|seen) (?:one|a graph)(?: before)?|start from (?:scratch|the beginning)|मुझे नहीं पता|ग्राफ़ क्या है|ನನಗೆ ಗೊತ್ತಿಲ್ಲ)$/

// Only interpret short answers while a specific onboarding question is pending.
// Other requests leave onboarding and go through the regular lesson router.
export function companionTurn(stage, text) {
  const s = withoutWake(text).toLowerCase().replace(/’/g, "'").replace(/[.,!?।]/gu, '').replace(/\s+/g, ' ').trim()
  const comfort = stage === 'welcome' || stage === 'check'
  const slow = /\b(?:speak|talk) (?:a (?:little|bit) )?(?:slower|slowly)\b|\b(?:speaking|talking) (?:a little |a bit |too |very )*fast\b|धीरे बोल|ನಿಧಾನವಾಗಿ ಮಾತನಾಡ/.test(s)
  const fast = /\b(?:speak|talk) (?:a (?:little|bit) )?faster\b|\b(?:speaking|talking) (?:too |very )slow\b|तेज़ बोल|ವೇಗವಾಗಿ ಮಾತನಾಡ/.test(s)
  const quick = comfort && /\b(?:too fast|a bit fast|a little fast|slower)\b|बहुत तेज़|धीरे|ನಿಧಾನವಾಗಿ/.test(s)
  const sluggish = comfort && /\b(?:too slow|faster)\b/.test(s)
  if (slow || fast || quick || sluggish) {
    const delta = fast || sluggish ? 0.15 : -0.15
    if (stage === 'welcome') stage = 'check'
    return { stage, prompt: stage || 'pace', delta }
  }
  if (!stage) return null
  if (/^(?:repeat|again|say that again|repeat that|what|sorry|दोहराओ|ಮತ್ತೆ ಹೇಳಿ)$/.test(s)) return { stage, prompt:stage }
  if (beginner.test(s)) return { prompt:'basics' }
  if (/^(?:skip|skip intro|skip introduction|start the lesson)$/.test(s)) return { stage:'invite', prompt:'invite' }
  if (comfort) {
    if (no.test(s) || /can't hear|cannot hear|too quiet|barely hear|not clearly|too soft|too loud|नहीं सुनाई|ಕೇಳಿಸುತ್ತಿಲ್ಲ/.test(s)) return { stage:'check', prompt:'volume' }
    if (yes.test(s) || /^(?:(?:yes|yeah|yep) )?i can hear (?:you|it)(?: (?:just |very )?(?:fine|well|clearly|perfectly|comfortably|now))*$/.test(s) || /^(?:yeah |yes )?(?:this is|that's|that is|it's) (?:fine|good|better|perfect)(?: now)?$/.test(s)) return { stage:'background', prompt:'background' }
  }
  if (stage === 'background') {
    if (no.test(s) || /^(?:not sure|no never|no i haven't|i haven't used (?:one|a graph)(?: before)?|this is my first time)$/.test(s)) return { prompt:'basics' }
    if (yes.test(s)) return { stage:'invite', prompt:'invite' }
  }
  if (stage === 'invite') {
    if (yes.test(s)) return { guide:true }
    if (no.test(s)) return { prompt:'explore' }
  }
  return null
}
