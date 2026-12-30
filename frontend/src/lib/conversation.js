import { memoryIntent } from './readingMemory.js'
import { chatAction, command, inferredAction, meaning, withoutWake } from './commands.js'
import { localSteps, validateSteps } from './voiceSequence.js'

// Keep content questions out of the optional command classifier. In wake
// mode only explicitly addressed questions may be sent to the tutor.
const question = /^(?:and at|what(?:'s| is| about| are| was| does)|how (?:about|far|much|long)|why|when|where|which|at \d+|reading at|distance at|(?:can you |please )?(?:give me|tell me|show me|read|pick) (?:a |an |the |any |one )?(?:random |sample )?(?:reading|point|value|distance)|(?:a |any )?random reading)\b|कितन|क्या है|क्यों(?=\s|$)|ಎಷ್ಟು|ಏಕೆ(?=\s|$)/iu
const here = /^(?:what(?:'s| is) (?:the )?(?:current )?(?:reading|value|distance)(?: here| now| right now| at this point)|where am i|(?:what is |what's |read |tell me )?(?:the )?(?:current|this) (?:reading|point)|यहाँ रीडिंग क्या है|ಈಗ ರೀಡಿಂಗ್ ಎಷ್ಟು)$/u
const basics = /^(?:(?:i (?:don't|do not|can't) understand (?:this|the) graph(?: at all)?[.,]? )?(?:can you |could you |please )?(?:teach|explain|guide|walk)(?: me)?(?: (?:this|the) graph| it)? from (?:the )?(?:beginning|start|basics|scratch)|i (?:don't|do not) understand (?:this|the) graph(?: at all)?)$/
const aliases = new Map([
  ['explain the axes','describe graph'], ['explain axes','describe graph'],
  ['read the axes','describe graph'], ['read axes','describe graph'],
  ['go back a little','rewind reading'], ['go back a bit','rewind reading'],
  ['rewind a little','rewind reading'], ['go back one reading','rewind reading'],
  ['wait, go back a little','rewind reading'], ['wait go back a little','rewind reading'],
  ['read question','repeat question'], ['read the next reading','next'],
  ['read the previous reading','previous'], ['switch to table mode','table mode'],
  ['switch to sound mode','sound mode'], ['resume playback','play'],
])

export function routeConversation(text, parsed = command(text, true)) {
  const { action } = parsed
  if (action === 'draft') return null
  const clean = action.replace(/’/g, "'").replace(/^please | please$/g, '')
  const choice = clean.match(/^(?:(?:can you |could you )?(?:open|choose|start|select|go to) )?lesson (?:number )?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)$/)
  if (choice) return { action: 'open lesson ' + choice[1] }
  const memory = memoryIntent(clean)
  if (memory === 'another reading') return { action:memory, value:clean.replace(/^(?:and|और|ಮತ್ತು) (?:at )?/u, '') }
  if (memory) return { action:memory }
  if (here.test(clean)) return { action: 'current reading' }
  if (basics.test(clean)) return { action: 'start over simply' }
  if (/\b(?:don['’]t|do not|never|not)\b/i.test(text)) return { question: true }
  if (aliases.has(clean)) return { action: aliases.get(clean) }
  if (/^(?:(?:can|could) you )?(?:walk me through (?:this|the) graph|guide me through (?:this|the) lesson|show me (?:where|when) the bus stopped)$/.test(clean)) {
    return { action: 'guided exploration' }
  }
  const steps = localSteps(parsed)
  if (steps) return { steps }
  if (inferredAction({ action, lesson: 0 })) return { action }
  const key = chatAction(text)
  if (key === 'end') return { action: 'end' }
  if (inferredAction({action:key, lesson:0}) || /^open lesson (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)$/.test(key)) {
    return { action:key }
  }
  if (question.test(clean)) return { question:true }
  return null
}

// An explanation may continue after a pause for thought. Commands and complete
// questions are answered at once.
const dangling = /\b(?:and|then|because|but|or|so|the|a|an|at|to|from|between)$|(?:^|\s)(?:और|फिर|क्योंकि|से|ಮತ್ತು|ನಂತರ|ಏಕೆಂದರೆ|ಇಂದ)$/iu
const explaining = /^(?:answer|i think|because|it|they)\b|\b(?:because|bus|cyclist|car|train|object|distance|speed|sound|note|line|slope|stopped|stationary|moved|moving|constant|steady)\b|[\u0900-\u0dff]/iu
export function mayContinue(text) {
  const clean = withoutWake(text).replace(/[.,!?।]+$/, '').trim()
  const words = clean.split(/\s+/).length
  if (words > 1 && dangling.test(clean)) return true
  if (words < 4 || meaning(clean) || !explaining.test(clean) || question.test(clean.toLowerCase())) return false
  const route = routeConversation(text)
  return !route || Boolean(route.question)
}

// "The sound did not change" explains the graph. It is not a question for the tutor.
export function isExplanation(text) {
  const clean = withoutWake(text)
  return clean.split(/\s+/).length > 3 && explaining.test(clean) && !question.test(clean.toLowerCase()) && !/\?$/.test(clean) && !/^(?:i|please|can|could)\b/i.test(clean)
}

// Revalidate all remote suggestions at the point of use, including the
// distinction between a single command and an ordered plan.
export function suggestedRoute(result) {
  if (!result || typeof result !== 'object') return null
  if (Object.hasOwn(result, 'steps')) {
    return validateSteps(result.steps) ? { steps:result.steps } : { notice:'invalidSequence' }
  }
  const action = inferredAction(result)
  return action ? { action } : null
}

export function mayClassify(text) {
  return text.length <= 240 && !/\b(?:answer|submit|send|save|clear|erase|delete|type|ask|stopped|stationary|because)\b|\d+\s*(?:km|minutes?|seconds?)\b/i.test(text)
}
