import { expect, it } from 'vitest'
import { companionTurn } from './companion.js'

it.each([
  ['Yes, I can hear you clearly.', 'No, never'],
  ['हाँ', 'मुझे नहीं पता'],
  ['ಹೌದು', 'ನನಗೆ ಗೊತ್ತಿಲ್ಲ'],
])('keeps %s and the learner’s experience in the opening conversation', (confirm, beginner) => {
  const next = companionTurn('welcome', confirm)
  expect(next.stage).toBe('background')
  expect(companionTurn(next.stage, beginner)).toEqual({ prompt:'basics' })
})

it('distinguishes speech pace from graph controls after setup', () => {
  expect(companionTurn('welcome', 'A little too fast').delta).toBeLessThan(0)
  expect(companionTurn('check', 'Please speak faster').delta).toBeGreaterThan(0)
  expect(companionTurn(null, 'Play it slower')).toBeNull()
  expect(companionTurn(null, 'Yes')).toBeNull()
  expect(companionTurn('invite', 'Submit answer')).toBeNull()
  expect(companionTurn('background', 'Open lesson two')).toBeNull()
})
