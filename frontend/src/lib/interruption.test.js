import { expect, it } from 'vitest'
import { interruption } from './interruption.js'

it('accepts short stops across languages and requires complete wake and end phrases', () => {
  for (const text of ['Pause!', 'रुको', 'ನಿಲ್ಲಿಸಿ']) expect(interruption(text, '', false)).toBe('interrupt')
  expect(interruption('Hey Drishti', '', true)).toBe('interrupt')
  expect(interruption('stop', '', false)).toBeNull()
  expect(interruption('Stop listening', '', true)).toBe('end')
})

it('does not interpret narration, answer fragments or quoted controls as commands', () => {
  for (const text of ['When did the bus stop?', 'open lesson two', 'give me a hint', 'stop']) {
    expect(interruption(text, 'Where did the bus stop?', true)).toBeNull()
  }
})

it('lets a student stop the welcome, but not the welcome stop itself', () => {
  const welcome = 'Say “stop listening” to end our chat. Can you hear me comfortably?'
  expect(interruption('Stop', welcome, true)).toBe('interrupt')
  expect(interruption('stop listening', welcome, true)).toBeNull()
})
