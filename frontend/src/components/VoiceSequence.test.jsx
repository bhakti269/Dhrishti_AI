// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import App from '../App.jsx'
import { AudioEngine } from '../lib/audioEngine.js'
import { api } from '../lib/api.js'
import { GRAPHS } from '../data/graphs.js'

let current, speech, host, root, audio, tutor, intent
const find = selector => host.querySelector(selector)
const say = async transcript => {
  await act(async () => {
    current.onresult({ results: [Object.assign([{ transcript }], { isFinal:true })] })
    current.onend()
    await vi.advanceTimersByTimeAsync(400)
  })
}
const finishSpeech = () => act(async () => speech.at(-1).onend())
const example = 'Hey Drishti, open lesson two, explain the axes, play it slowly and then give me a hint.'

beforeEach(async () => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    abort() { current = null }
  })
  speech = []
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text } })
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{lang:'en-IN',localService:true}],
    cancel: vi.fn(), speak: utterance => speech.push(utterance),
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  intent = vi.spyOn(api, 'voiceIntent')
  tutor = vi.spyOn(api, 'tutorTurn').mockResolvedValue({reply:'First clue', level:1})
  audio = vi.spyOn(AudioEngine.prototype, 'play').mockImplementation(() => {})
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<App lang="en" studentChange={{current:null}} health={{tutor:'gemini'}} />))
  await act(async () => find('.hands input').click())
  await act(async () => find('.hands .primary').click())
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('uses the new lesson, waits for speech and slow playback, then requests exactly one hint', async () => {
  await say(example)
  expect(speech.at(-1).text).toContain(GRAPHS[1].question.en)
  expect(audio).not.toHaveBeenCalled()
  await finishSpeech()
  expect(speech.at(-1).text).toContain('Across')
  expect(speech.at(-1).text).toContain(GRAPHS[1].title.en)
  expect(audio).not.toHaveBeenCalled()
  await finishSpeech()
  expect(audio).toHaveBeenCalledTimes(1)
  const {secondsPerUnit, onEnd, toX} = audio.mock.lastCall[0]
  expect(secondsPerUnit).toBe(2 / GRAPHS[1].x_axis.tick_step)
  expect(toX).toBe(GRAPHS[1].points.at(-1).x)
  expect(tutor).not.toHaveBeenCalled()
  await act(async () => onEnd())
  expect(tutor).toHaveBeenCalledTimes(1)
  expect(tutor).toHaveBeenCalledWith(expect.objectContaining({lessonId: GRAPHS[1].id, answer:''}))
  expect(intent).not.toHaveBeenCalled()
})

it('ignores narration echo and discards late completion after a voice stop', async () => {
  await say(example)
  const stale = speech.at(-1).onend
  await say('play the graph')
  expect(audio).not.toHaveBeenCalled()
  await say('stop')
  await act(async () => stale())
  expect(audio).not.toHaveBeenCalled()
  expect(tutor).not.toHaveBeenCalled()
  expect(find('.hands [role=status]').textContent).not.toContain('Step')
})

it('checks the full provider plan before running and protects a draft', async () => {
  await say('Hey Drishti, answer five')
  await say(example)
  expect(find('#answer').value).toBe('five')
  expect(find('.start select').value).toBe(GRAPHS[0].id)
  intent.mockResolvedValueOnce({steps:[{action:'play',lesson:0},{action:'submit answer',lesson:0}]})
  await say('do the sequence')
  expect(audio).not.toHaveBeenCalled()
  expect(tutor).not.toHaveBeenCalled()
  intent.mockResolvedValueOnce({steps:[{action:'play',lesson:0},{action:'hint',lesson:0}]})
  await say('could i listen and get a clue afterwards')
  expect(audio).toHaveBeenCalledTimes(1)
  const stale = audio.mock.lastCall[0].onEnd
  await say('cancel')
  await act(async () => stale())
  expect(tutor).not.toHaveBeenCalled()
  expect(find('#answer').value).toBe('five')
})

it('lets the learner pace live region announcements with continue', async () => {
  await say('Hey Drishti, voice off')
  await say('repeat question then give me a hint')
  expect(find('[data-voice-continue]')).toBeTruthy()
  expect(tutor).not.toHaveBeenCalled()
  await say('continue')
  expect(tutor).toHaveBeenCalledTimes(1)
})

it('does not start a partial sequence on a missing lesson or when speed cannot be changed', async () => {
  await say('Hey Drishti, open lesson 999 then play')
  expect(find('.start select').value).toBe(GRAPHS[0].id)
  expect(audio).not.toHaveBeenCalled()
  await say('table mode')
  await say(example)
  expect(find('.start select').value).toBe(GRAPHS[0].id)
  expect(audio).not.toHaveBeenCalled()
  expect(tutor).not.toHaveBeenCalled()
})

it('cancels a pending sequence on manual takeover', async () => {
  await say(example)
  const stale = speech.at(-1).onend
  await act(async () => find('.hands button:not(.mic-off):not(details button)').click())
  await act(async () => stale())
  expect(audio).not.toHaveBeenCalled()
  expect(tutor).not.toHaveBeenCalled()
  expect(find('.hands [role=status]').textContent).not.toContain('Step')
})
