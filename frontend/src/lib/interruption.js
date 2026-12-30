import { chatAction, fold, withoutWake } from './commands.js'

const normalize = text => fold(text.replace(/[.,!?।…”“"'’]/gu, ' '))

// Never classify narration as a lesson request. A short, explicit stop or
// wake phrase can take the floor. All other words during narration are discarded.
export function interruption(text, spoken, complete) {
  const words = normalize(text)
  if (!words) return null
  const addressed = withoutWake(text) !== text.trim()
  if (!complete && !/^(?:pause|रुको|रोको|ನಿಲ್ಲಿಸಿ)$/.test(words)) return null
  const action = chatAction(text)
  const wakeOnly = addressed && !withoutWake(text).replace(/[.!?।]/gu, '').trim()
  if (!wakeOnly && action !== 'pause' && action !== 'end' &&
      !/^(?:cancel|cancel sequence|stop sequence|interrupt)$/.test(words)) return null
  // The welcome quotes “stop listening”. That must not block a student's plain "stop".
  if (words === 'stop') spoken = spoken?.replace(/“stop listening”/giu, ' ')
  if (spoken && (' ' + normalize(spoken) + ' ').includes(' ' + words + ' ')) return null
  return action === 'end' ? 'end' : 'interrupt'
}
