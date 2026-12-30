// @vitest-environment jsdom
import { mayContinue } from '../lib/conversation.js'
import { expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../App.jsx'
import { AudioEngine } from '../lib/audioEngine.js'
import { api } from '../lib/api.js'

const SAY = {
  en: { table: 'table mode', wakeTable: 'Hey Drishti, table mode', draft: 'Answer four minutes', words: 'four minutes',
    close: 'close assistant', wake: 'Hi Dristi', stop: 'stop listening' },
  hi: { table: 'तालिका मोड', wakeTable: 'हे दृष्टि, तालिका मोड', draft: 'उत्तर चार मिनट', words: 'चार मिनट',
    close: 'असिस्टेंट बंद करो', wake: 'हे दृष्टि', stop: 'सुनना बंद करो' },
  kn: { table: 'ಕೋಷ್ಟಕ ಮೋಡ್', wakeTable: 'ಹೇ ದೃಷ್ಟಿ, ಕೋಷ್ಟಕ ಮೋಡ್', draft: 'ಉತ್ತರ ನಾಲ್ಕು ನಿಮಿಷ', words: 'ನಾಲ್ಕು ನಿಮಿಷ',
    close: 'ಸಹಾಯಕ ಮುಚ್ಚಿ', wake: 'ಹೇ ದೃಷ್ಟಿ', stop: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ' },
}

it.each(['en', 'hi', 'kn'])('waits for consent, wakes, changes view, drafts without sending and stops in %s', async (lang) => {
  const phrases = SAY[lang]
  localStorage.clear() // table mode is remembered between visits
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  let current
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    abort() { current = null }
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  const tutor = vi.spyOn(api, 'tutorTurn')
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const find = selector => document.querySelector(selector)
  const say = async phrase => {
    const result = Object.assign([{transcript:phrase}], {isFinal:true})
    await act(async () => {
      current.onresult({results:[result]})
      current.onend()
      await vi.advanceTimersByTimeAsync(mayContinue(phrase) ? 1900 : 400)
    })
  }
  try {
    await act(async () => root.render(<App lang={lang} studentChange={{current:null}} />))
    expect(current).toBeUndefined()
    const help = find('.hands details').textContent
    expect(help.split('Say keyboard shortcuts').length - 1).toBe(lang === 'en' ? 1 : 0)
    await act(async () => find('.hands .primary').click())
    await say(phrases.table)
    expect(find('.readings')).toBeNull()
    await say(phrases.wakeTable)
    expect(find('.readings')).toBeTruthy()
    expect(find('#assistant').hidden).toBe(false)
    await say(phrases.draft)
    expect(find('#answer').value).toBe(phrases.words)
    expect(tutor).not.toHaveBeenCalled()
    await say(phrases.close)
    expect(find('#assistant').hidden).toBe(true)
    await say(phrases.wake)
    expect(find('#assistant').hidden).toBe(false)
    await say(phrases.stop)
    expect(find('.mic-off')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('does not keep saying "Listening" after the assistant is closed', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('SpeechRecognition', class {
    start() {}
    abort() {}
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const find = selector => document.querySelector(selector)
  try {
    await act(async () => root.render(<App lang="en" studentChange={{current:null}} />))
    await act(async () => find('.launcher').click())
    await act(async () => find('.mic').click())
    expect(find('.voice-note').textContent).toContain('Listening')
    await act(async () => find('.dismiss').click())
    expect(find('.voice-note').textContent).toBe('')
  } finally {
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('only resolves unfamiliar wake-window speech with consent and cancels stale replies', async () => {
  localStorage.clear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  let current
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    abort() { current = null }
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  const intent = vi.spyOn(api, 'voiceIntent')
  const tutor = vi.spyOn(api, 'tutorTurn')
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const find = selector => host.querySelector(selector)
  const click = selector => act(async () => find(selector).click())
  const say = async transcript => {
    await act(async () => {
      current.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] })
      current.onend()
      await vi.advanceTimersByTimeAsync(mayContinue(transcript) ? 1900 : 400)
    })
  }
  try {
    await act(async () => root.render(<App lang="en" studentChange={{ current: null }} health={{ tutor: 'gemini' }} />))
    await click('.hands .primary')
    await say('Hey Drishti, show me the numbers instead')
    expect(find('.status').textContent).toContain('Could you say that again?')
    await say('repeat question')
    const question = find('.status').textContent
    await act(async () => vi.advanceTimersByTimeAsync(25000))
    await say('unrelated conversation')
    await say('some more background speech')
    expect(find('.status').textContent).toBe(question)
    await act(async () => vi.advanceTimersByTimeAsync(36000))
    await say('table mode')
    expect(find('.readings')).toBeNull()
    await say('Hey Drishti, hold on')
    expect(intent).not.toHaveBeenCalled()
    await say('stop listening')
    await click('.hands input')
    await click('.hands .primary')
    await say('show me the numbers instead')
    await say('Hey Drishti, hold on')
    await say('Answer four minutes')
    expect(intent).not.toHaveBeenCalled()
    expect(find('#answer').value).toBe('four minutes')
    intent.mockResolvedValueOnce({ action: 'table mode', lesson: 0 })
    await say('show me the numbers instead')
    expect(intent).toHaveBeenCalledWith('show me the numbers instead', 'en', expect.any(AbortSignal))
    expect(find('.readings')).toBeTruthy()
    intent.mockResolvedValueOnce({ action: 'open lesson', lesson: 2 })
    await say('the second exercise please')
    expect(find('#answer').value).toBe('four minutes')
    intent.mockResolvedValueOnce({ action: 'submit answer', lesson: 0 })
    await say('Hey Drishti, send that for me')
    expect(tutor).not.toHaveBeenCalled()
    expect(find('.status').textContent).toContain('Could you say that again?')
    await say('repeat question')
    intent.mockResolvedValueOnce({ action: 'unknown', lesson: 0 })
    await say('background speech')
    expect(find('.status').textContent).toBe(question)
    await say('close assistant')
    await say('Hey Drishti')
    intent.mockRejectedValueOnce(new Error('offline'))
    await say('could you try that again')
    expect(find('.status').textContent).toContain('Gemini is unavailable')
    let finish
    intent.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    await say('could we go back to sounds')
    const signal = intent.mock.lastCall[2]
    await say('stop')
    expect(signal.aborted).toBe(true)
    await act(async () => finish({ action: 'sound mode', lesson: 0 }))
    expect(find('.readings')).toBeTruthy()
    await say('sound mode')
    expect(find('.readings')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('follows the current lesson, reading and tutor reply without submitting a draft or spending a hint on replay', async () => {
  localStorage.clear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  let current
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    abort() { current = null }
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  const intent = vi.spyOn(api, 'voiceIntent')
  const tutor = vi.spyOn(api, 'tutorTurn')
    .mockResolvedValueOnce({ reply: 'First clue', level: 1 })
    .mockResolvedValueOnce({ reply: 'Second clue', level: 2 })
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const find = selector => host.querySelector(selector)
  const status = () => find('.status').textContent
  const say = async transcript => {
    await act(async () => {
      current.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] })
      current.onend()
      await vi.advanceTimersByTimeAsync(420)
    })
    await act(async () => vi.advanceTimersByTimeAsync(400))
  }
  try {
    await act(async () => root.render(<App lang="en" studentChange={{current:null}} health={{tutor:'gemini'}} />))
    await act(async () => find('.hands input').click())
    await act(async () => find('.hands .primary').click())
    const original = find('.start select').value
    const audio = vi.spyOn(AudioEngine.prototype, 'play').mockImplementation(() => {})
    vi.spyOn(AudioEngine.prototype, 'playTone').mockImplementation(() => {})
    await say('Hey Drishti, first')
    await say('mark start')
    await say('next')
    await say('mark end')
    await say('replay section')
    expect(audio.mock.lastCall[0]).toMatchObject({fromX: 0, toX: 2})
    const normal = audio.mock.lastCall[0].secondsPerUnit
    await act(async () => audio.mock.lastCall[0].onEnd())
    await say('a little slower')
    expect(audio.mock.lastCall[0].secondsPerUnit).toBeGreaterThan(normal)
    await say('again')
    expect(audio.mock.lastCall[0]).toMatchObject({fromX: 0, toX: 2})
    expect(audio).toHaveBeenCalledTimes(3)
    await say('what does that mean')
    expect(status()).toContain('larger than')
    await say('Hey Drishti, open lesson two')
    expect(find('.start select').value).not.toBe(original)
    await say('the previous one')
    expect(find('.start select').value).toBe(original)
    await say('table mode')
    await say('next reading')
    const reading = status()
    expect(reading).toContain('2 minutes')
    await say('again')
    expect(status()).toBe(reading)
    await say('the next one')
    expect(status()).toContain('4 minutes')
    await say('what does that mean?')
    expect(status()).toContain('larger than')
    await say('the previous one')
    expect(status()).toBe(reading)
    await say('Answer my draft')
    await say('repeat question')
    await say('what does that mean?')
    expect(find('#answer').value).toBe('my draft')
    expect(tutor).toHaveBeenCalledWith(expect.objectContaining({answer: '', level: 0}))
    await say('again')
    expect(status()).toBe('First clue')
    expect(tutor).toHaveBeenCalledTimes(1)
    await say('explain that')
    expect(tutor).toHaveBeenCalledWith(expect.objectContaining({answer: '', level: 1}))
    await say('the previous one')
    expect(status()).toBe('First clue')
    await say('the next one')
    expect(status()).toBe('Second clue')
    expect(intent).not.toHaveBeenCalled()
    intent.mockResolvedValueOnce({action: 'again', lesson: 0})
    await say('would you mind going over that once more')
    expect(status()).toBe('Second clue')
    expect(tutor).toHaveBeenCalledTimes(2)
    expect(find('#answer').value).toBe('my draft')
    await act(async () => vi.advanceTimersByTimeAsync(121000))
    await say('Hey Drishti, again')
    expect(status()).toContain('Which part')
    await say('repeat question')
    await say('the next one')
    expect(find('.start select').value).toBe(original)
    expect(find('#answer').value).toBe('my draft')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
