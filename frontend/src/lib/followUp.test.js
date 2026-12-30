import { expect, it } from 'vitest'
import { command, inferredAction } from './commands.js'
import { resolveFollowUp, simpleIntro, explainReading } from './followUp.js'
import { PRACTICE_GRAPH } from './practice.js'

it.each([
  ['again', 'feedback', 'current feedback'], ['again', 'section', 'replay section'],
  ['again', 'question', 'repeat question'], ['again', 'graph', 'restart graph'],
  ['the previous one', 'reading', 'previous'], ['the previous one', 'lesson', 'previous lesson'],
  ['the previous one', 'feedback', 'previous feedback'], ['the previous one', 'axes', null],
  ['the next one', 'table', 'next'], ['what does that mean?', 'reading', 'explain reading'],
  ['what does that mean?', 'feedback', 'hint'], ['no, the other one', 'mode', 'table mode'],
  ['the other one', 'feedback', null], ['a little slower', 'feedback', 'current feedback'],
  ['I didn’t understand anything', null, 'simple introduction'],
  ['फिर से', 'reading', 'current reading'], ['पिछला वाला', 'lesson', 'previous lesson'],
  ['ಅದರ ಅರ್ಥ ಏನು', 'section', 'explain section'], ['ಮತ್ತೊಮ್ಮೆ', 'axes', 'describe graph'],
])('interprets %s after %s as %s', (phrase, kind, expected) => {
  const { action } = command(phrase, true)
  expect(inferredAction({ action, lesson: 0 })).toBe(action)
  expect(resolveFollowUp(action, {kind}, {})).toBe(expected)
  expect(command(phrase, false)).toBeNull()
})

it('keeps playback, practice and mode choices scoped', () => {
  expect(resolveFollowUp('slower please', { kind: 'graph' }, { playing: true })).toBe('slow speed')
  expect(resolveFollowUp('previous one', { kind: 'practice' }, { practice: true })).toBe('previous step')
  expect(resolveFollowUp('other one', { kind: 'mode' }, { inTable: true })).toBe('sound mode')
  expect(resolveFollowUp('again', null, {})).toBeNull()
  expect(inferredAction({ action: 'explain reading', lesson: 0 })).toBeNull()
})

it('uses the actual endpoints and avoids interpreting movement between them', () => {
  expect(explainReading(PRACTICE_GRAPH, 1, 2, 'en')).toContain('2 seconds, 2 metres. Then, 4 seconds, 2 metres')
  expect(explainReading(PRACTICE_GRAPH, 1, 2, 'en')).toContain('the same')
  expect(explainReading(PRACTICE_GRAPH, 0, 0, 'en')).toContain('first reading')
  expect(simpleIntro(PRACTICE_GRAPH, 'en', true)).not.toContain('note')
})
