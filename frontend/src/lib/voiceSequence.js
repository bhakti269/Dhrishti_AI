import rules from '../../../shared/voice-sequence.json'
import { command, inferredAction } from './commands.js'

const numbers = 'zero one two three four five six seven eight nine ten'.split(' ')
const aliases = new Map([
  ['explain the axes', 'describe graph'], ['explain axes', 'describe graph'],
  ['read the axes', 'describe graph'], ['read axes', 'describe graph'],
  ['describe the graph', 'describe graph'], ['play it', 'play'], ['play graph', 'play'],
  ['play the graph', 'play'], ['read the question', 'repeat question'],
  ['read question', 'repeat question'], ['repeat the question', 'repeat question'],
  ['give me a hint', 'hint'], ['give me a clue', 'hint'], ['a hint', 'hint'],
  ['switch to table mode', 'table mode'], ['switch to sound mode', 'sound mode'],
])

// A draft is a single opaque utterance, even if it contains command words.
export function localSteps(parsed) {
  if (parsed.action === 'draft' || parsed.action.length > 240) return null
  const chunks = parsed.action.split(/\s*(?:[,;।]+\s*(?:(?:and )?then |and )?|\s+(?:and then|then|and|और फिर|फिर|और|ನಂತರ|ಮತ್ತು)\s+)\s*/u)
  const steps = []
  for (const part of chunks) {
    const text = part.trim().replace(/^please /, '').replace(/ please$/, '')
    if (/^play(?: it| the graph| graph)? slowly$/.test(text)) {
      steps.push({ action: 'slow speed', lesson: 0 }, { action: 'play', lesson: 0 })
      continue
    }
    if (chunks.length === 1) return null
    const action = aliases.get(text) || command(text, true).action.replace(/ reading$/, '')
    const open = action.match(/^open lesson (\w+)$/)
    const lesson = open && (Number(open[1]) || numbers.indexOf(open[1]))
    if (open && !(lesson > 0)) return null
    steps.push({ action: open ? 'open lesson' : action, lesson: lesson || 0 })
  }
  return steps.every(s => inferredAction(s)) ? steps : null
}

// Check the entire plan before changing the lesson, including server-produced steps.
export function validateSteps(steps) {
  return Array.isArray(steps) && steps.length >= 2 && steps.length <= rules.maximum &&
    steps.every((step, i) => inferredAction(step) && Object.keys(step).length === 2 && (
      rules.allowed.includes(step.action) ||
      (i === 0 && rules.firstOnly.includes(step.action)) ||
      (i === steps.length - 1 && rules.lastOnly.includes(step.action))
    ))
}

export function prepareSequence(steps, { lessons, graphId, inTable, answer }) {
  if (!validateSteps(steps)) return { error: 'invalidSequence' }
  let lessonId = graphId
  let table = inTable
  for (const {action, lesson} of steps) {
    if (rules.firstOnly.includes(action)) {
      if (answer.trim()) return { error: 'draftProtected' }
      const position = lessons.findIndex(g => g.id === graphId)
      const target = lesson ? lesson - 1 : position + (action === 'next lesson' ? 1 : -1)
      if (!lessons[target]) return { error: 'noLesson' }
      lessonId = lessons[target].id
    }
    if (action === 'table mode') table = true
    if (action === 'sound mode') table = false
    if (table && ['slow speed', 'normal speed'].includes(action)) return { error: 'needSound' }
  }
  return { steps, lessonId, selecting: rules.firstOnly.includes(steps[0].action) }
}
