// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let made, behave, listen
beforeEach(async () => {
  made = []
  window.SpeechRecognition = class {
    static available = async () => 'available'
    constructor() { made.push(this) }
    start() { queueMicrotask(() => behave(this)) }
    stop() { this.onend?.() }
    abort() {}
  }
  vi.resetModules()
  ;({ listen } = await import('./listen.js'))
})
afterEach(() => { delete window.SpeechRecognition })

const hear = () => new Promise((resolve) => {
  let text = ''
  listen('en', { commands: true, onText: (t) => { text = t }, onEnd: (error) => resolve({ text, error }) })
})
const works = (r) => {
  r.onstart()
  r.onresult({ results: [Object.assign([{ transcript: 'hey Drishti play' }], { isFinal: true })] })
  r.onend()
}

it('uses the normal engine when the offline one never starts, and remembers it', async () => {
  behave = (r) => (r.processLocally ? r.onend() : works(r))
  expect(await hear()).toEqual({ text: 'hey Drishti play', error: null })
  expect(await hear()).toEqual({ text: 'hey Drishti play', error: null })
  expect(made.map((r) => Boolean(r.processLocally))).toEqual([true, false, false])
})

it('keeps the offline engine when it works', async () => {
  behave = works
  expect((await hear()).text).toBe('hey Drishti play')
  expect(made.map((r) => r.processLocally)).toEqual([true])
})

it('reports a failure instead of retrying silently when no engine starts', async () => {
  behave = (r) => r.onend()
  expect((await hear()).error).toBe('micStuck')
})

it('does not go around a blocked microphone', async () => {
  behave = (r) => r.onerror({ error: 'not-allowed' })
  expect((await hear()).error).toBe('micBlocked')
  expect(made).toHaveLength(1)
})
