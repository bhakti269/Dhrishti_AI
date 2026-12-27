// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../App.jsx'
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
      await vi.advanceTimersByTimeAsync(400)
    })
  }
  try {
    await act(async () => root.render(<App lang={lang} studentChange={{current:null}} />))
    expect(current).toBeUndefined()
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
