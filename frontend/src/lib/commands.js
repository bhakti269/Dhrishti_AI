const wake = /^(?:(?:hey|hi|hello|okay),?\s+(?:dhrishti|drishti ai|dristhi|dristi|drishti|drishtee)|(?:हे|हाय|हेलो)\s*दृष्टि|(?:ಹೇ|ಹಾಯ್|ಹಲೋ)\s*ದೃಷ್ಟಿ)(?=$|[\s,.!?])[,\s.!?]*/iu
export function command(text, active) {
  const input = text.trim().replace(/[.?!।]+$/u, '')
  const prefix = input.match(wake)
  if (!prefix && !active) return null
  const body = input.slice(prefix?.[0].length || 0).trim()
  const draft = body.match(/^(?:answer|type|ask|my answer is)\s+(.+)/i)
  return { wake: Boolean(prefix), action: draft ? 'draft' : body.toLowerCase() || 'wake', value: draft?.[1] }
}
export const help = 'Say keyboard shortcuts, focus player, repeat, read feedback, play, pause, describe graph, repeat question, first, next, previous, last, mark start, mark end, replay section, slow speed, normal speed, table mode, sound mode, voice on, voice off, English, Hindi, Kannada, list lessons, open lesson two, next lesson, previous lesson, start practice, skip practice, read instructions, try step, next step, previous step, finish practice, exit practice, hint, compare, dictate answer, read answer, clear answer, submit answer, save final answer, close assistant or stop listening. Say answer followed by your words to draft a response.'
