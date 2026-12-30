// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listen } from './listen.js'
import { mayContinue } from './conversation.js'

let mics
beforeEach(() => {
  vi.useFakeTimers()
  mics = []
  window.SpeechRecognition = class {
    constructor() { mics.push(this) }
    start() { this.onstart?.() }
    stop() { this.onend?.() }
    abort() { this.aborted = true }
  }
})
afterEach(() => { delete window.SpeechRecognition; vi.useRealTimers() })
const hear = (text, isFinal = true) => mics.at(-1).onresult({ results: [Object.assign([{ transcript: text }], { isFinal })] })

for (const live of [true, false]) {
  it(`joins an answer that has a pause in it (live ${live})`, async () => {
    let text = '', complete, ended = 0
    listen('en', { live, commands: !live, more: mayContinue, onText: (t, c) => { text = t; complete = c }, onEnd: () => { ended++ } })
    await vi.advanceTimersByTimeAsync(0)
    hear('the cyclist stopped from 30 to')
    mics.at(-1).onend()
    expect(mics).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1000)
    expect(ended).toBe(0)
    hear('50 seconds', false)
    await vi.advanceTimersByTimeAsync(3000)
    hear('50 seconds because the distance stayed at 150 metres')
    mics.at(-1).onend()
    await vi.advanceTimersByTimeAsync(1600)
    expect(text).toBe('the cyclist stopped from 30 to 50 seconds because the distance stayed at 150 metres')
    expect(complete).toBe(true)
    expect(ended).toBe(1)
    await vi.advanceTimersByTimeAsync(20000)
    expect(ended).toBe(1)
  })
}

it('repairs a range of round numbers that was joined into one', async () => {
  let text
  listen('en', { onText: t => { text = t }, onEnd: () => {} })
  await vi.advanceTimersByTimeAsync(0)
  hear('it stopped from a 3250 seconds')
  expect(text).toBe('it stopped from 30 to 50 seconds')
  hear('the bus was built in 3250')
  expect(text).toBe('the bus was built in 3250')
})

it('answers a command or a question without waiting', async () => {
  const onEnd = vi.fn()
  listen('en', { commands: true, more: mayContinue, onText: () => {}, onEnd })
  await vi.advanceTimersByTimeAsync(0)
  hear('what is the distance at 4 minutes')
  mics.at(-1).onend()
  expect(onEnd).toHaveBeenCalledOnce()
})

it.each([
  ['Play the graph', false], ['Hey Drishti, open lesson two', false], ['Submit answer', false], ['Next reading', false],
  ['What is the distance at 10 seconds?', false], ['Compare them', false], ['अगला पाठ', false], ['ಮುಂದಿನ ಪಾಠ', false],
  ['The cyclist moved at a steady speed', true], ['The bus did not move after that', true], ['Play the graph and then', true],
])('knows whether “%s” may go on', (text, expected) => expect(mayContinue(text)).toBe(expected))
