// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import App from '../App.jsx'
import { AudioEngine } from '../lib/audioEngine.js'
import { api } from '../lib/api.js'

let current, speech, host, root, audio, tutor
const find = selector => host.querySelector(selector)
const say = async transcript => {
  await act(async () => {
    current.onresult({ results: [Object.assign([{ transcript }], { isFinal:true })] })
    current.onend()
    await vi.advanceTimersByTimeAsync(400)
  })
}
beforeEach(async () => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    stop() {}
    abort() { current = null }
  })
  speech = []
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text } })
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{lang:'en-IN',localService:true}],
    cancel: vi.fn(), speak: utterance => speech.push(utterance),
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  tutor = vi.spyOn(api, 'tutorTurn').mockResolvedValue({reply:'First clue', level:1})
  audio = vi.spyOn(AudioEngine.prototype, 'play').mockImplementation(() => {})
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<App lang="en" studentChange={{current:null}} health={{tutor:'gemini'}} />))
  await act(async () => find('.launcher').click())
  await act(async () => find('.live-toggle').click())
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('shows interim words, sends once, speaks the visible reply and waits for silence to listen again', async () => {
  const first = current
  await act(async () => first.onresult({ results: [Object.assign([{ transcript:'What about' }], {isFinal:false})] }))
  expect(find('.live-partial').textContent).toContain('What about')
  expect(tutor).not.toHaveBeenCalled()
  const result = 'At 4 minutes the distance is 2 kilometres.'
  tutor.mockImplementationOnce(async () => {
    speechSynthesis.speaking = true
    return { kind:'reading', reply:result, level:0 }
  })
  await say('What about four?')
  expect(tutor).toHaveBeenCalledTimes(1)
  expect(tutor.mock.calls[0][0].answer).toBe('What about four?')
  expect(find('.live-partial')).toBeNull()
  expect(find('.turns').textContent).toContain(result)
  expect(speech.at(-1).text).toBe(result)
  await act(async () => vi.advanceTimersByTimeAsync(800))
  expect(current).toBe(first)
  speechSynthesis.speaking = false
  await act(async () => vi.advanceTimersByTimeAsync(600))
  expect(current).not.toBe(first)
  await say('Give me a random reading')
  expect(tutor).toHaveBeenCalledTimes(2)
})

it('pauses and resumes from the saved position without needing a wake word or backend', async () => {
  const stop = vi.spyOn(AudioEngine.prototype, 'stop').mockReturnValue(2)
  await say('Play the graph')
  expect(audio).toHaveBeenCalledOnce()
  await say('Could you pause the graph please?')
  expect(stop).toHaveBeenCalled()
  expect(find('.turns').textContent).toContain('Paused')
  await say('Resume')
  expect(audio.mock.calls.at(-1)[0].fromX).toBe(2)
  expect(tutor).not.toHaveBeenCalled()
  await say('When did the bus stop?')
  expect(tutor.mock.calls[0][0].answer).toBe('When did the bus stop?')
})

it('does not send unfinished speech or play a stale answer after closing', async () => {
  await act(async () => {
    current.onresult({ results: [Object.assign([{ transcript:'unfinished' }], {isFinal:false})] })
    current.onend()
    await vi.advanceTimersByTimeAsync(400)
  })
  expect(tutor).not.toHaveBeenCalled()
  let finish
  tutor.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await say('Tell me a reading')
  await act(async () => find('.dismiss').click())
  expect(tutor.mock.calls[0][0].signal.aborted).toBe(true)
  await act(async () => finish({reply:'late answer',level:1}))
  expect(find('.turns').textContent).not.toContain('late answer')
  expect(speech.at(-1).text).not.toBe('late answer')
})

it('ends by voice and can start again from hands-free without a competing microphone', async () => {
  await say('Stop listening')
  expect(find('.live-toggle').textContent).toContain('Start live chat')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti, start live chat')
  expect(find('.live-toggle').textContent).toContain('End live chat')
  expect(find('.hands')).toBeNull()
  await say('Explain the axes')
  expect(find('.turns').textContent).toContain('minutes')
  expect(tutor).not.toHaveBeenCalled()
})

it('stops on permission failure without repeatedly asking or sending a partial question', async () => {
  await act(async () => {
    current.onerror({ error:'not-allowed' })
    await vi.advanceTimersByTimeAsync(5000)
  })
  expect(find('.live-toggle').textContent).toContain('Start live chat')
  expect(find('.voice-note').textContent).toMatch(/microphone/i)
  expect(tutor).not.toHaveBeenCalled()
})

it('allows an emergency pause after the hands-free wake window has expired', async () => {
  await say('Stop listening')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti, play the graph')
  expect(audio).toHaveBeenCalledOnce()
  const stop = vi.spyOn(AudioEngine.prototype, 'stop').mockReturnValue(2)
  await act(async () => vi.advanceTimersByTimeAsync(32000))
  await say('Please pause the graph')
  expect(stop).toHaveBeenCalledOnce()
})
