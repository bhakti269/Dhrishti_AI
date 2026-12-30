// @vitest-environment jsdom
import { mayContinue } from '../lib/conversation.js'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from '../lib/api.js'
import { GRAPHS } from '../data/graphs.js'
import { savePlayerPreferences } from '../lib/practice.js'
import { UI } from '../lib/words.js'
import { VOICE } from '../lib/voiceWords.js'

const spoken = vi.hoisted(() => [])
vi.mock('../lib/speech.js', () => ({
  hasVoice: () => true, isSpeaking: () => false, retryVoices() {}, setBackendVoices() {}, stopSpeaking() {},
  speak: (text) => spoken.push(text),
}))
const { default: App } = await import('../App.jsx')

let root
const find = (selector) => document.querySelector(selector)
const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text))
const last = () => spoken.at(-1)

async function open(lang = 'en') {
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<App lang={lang} setLang={() => {}} studentChange={{ current: null }} />))
}
async function press(key, target = document.activeElement) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    await new Promise((done) => requestAnimationFrame(done))
  })
}
// jsdom does not move the focus on Tab, so do both parts.
async function tabTo(element) {
  await press('Tab')
  await act(async () => element.focus())
}

beforeEach(() => {
  localStorage.clear()
  spoken.length = 0
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(api, 'lessons').mockResolvedValue([])
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each(['en', 'hi', 'kn'])('the first key explains the page, reads the question and goes to the graph in %s', async (lang) => {
  await open(lang)
  expect(spoken).toEqual([])
  await press('x', document.body)
  expect(spoken).toEqual([UI[lang].spokenWelcome(GRAPHS[0].question[lang])])
  expect(last()).toContain(GRAPHS[0].question[lang])
  expect(document.activeElement).toBe(find('.player'))
  await press('i')
  expect(last()).toContain(GRAPHS[0].title[lang])
})

it('a first Tab still goes to the first control, and later ones say their names', async () => {
  await open()
  await tabTo(button('Start guided practice'))
  expect(spoken).toEqual([UI.en.spokenWelcome(GRAPHS[0].question.en)])
  expect(document.activeElement.textContent).toBe('Start guided practice')
  await tabTo(button('Play'))
  expect(last()).toBe('Play. Button') // without the key name drawn on it
  await tabTo(find('.start select'))
  expect(last()).toContain(`Graph. ${GRAPHS[0].title.en}. List`)
  await tabTo(find('.help summary'))
  expect(last()).toContain('Keyboard controls. Closed')
})

it('letters work from any control, but not while typing', async () => {
  await open()
  await press('x', document.body)
  await act(async () => button('Mark start').focus())
  await press('q')
  expect(last()).toBe(GRAPHS[0].question.en)
  expect(document.activeElement).toBe(find('.player'))
  await press('a')
  expect(document.activeElement).toBe(find('#answer'))
  expect(last()).toBe(UI.en.answerHelp)
  const before = spoken.length
  await press('q')
  expect(spoken).toHaveLength(before)
  await press('Escape')
  expect(last()).toBe(UI.en.backAtGraph)
  expect(document.activeElement).toBe(find('.player'))
})

it.each(['en', 'hi', 'kn'])('J reads every key in words a voice can say in %s', async (lang) => {
  await open(lang)
  await press('x', document.body)
  await press('j')
  for (const [, what] of UI[lang].keys) expect(last()).toContain(what)
  expect(last()).not.toMatch(/[←→[\]/]/)
})

it('N opens each graph in turn and reads its question', async () => {
  await open()
  await press('x', document.body)
  await press('n')
  expect(find('.start select').value).toBe(GRAPHS[1].id)
  expect(last()).toContain(GRAPHS[1].question.en)
  for (let i = 1; i < GRAPHS.length; i += 1) await press('n')
  expect(find('.start select').value).toBe(GRAPHS[0].id)
})

it('stays out of the way of a screen reader when the app voice is off', async () => {
  savePlayerPreferences({ appVoice: false, tableMode: false, slow: false })
  await open()
  await press('x', document.body)
  await tabTo(button('Play'))
  await press('n', button('Play'))
  expect(spoken).toEqual([])
  expect(find('.start select').value).toBe(GRAPHS[0].id)
})

it('a click on a control does not start the welcome; a tap on an empty place does', async () => {
  await open()
  await act(async () => button('Graph info').click())
  expect(spoken).toHaveLength(1)
  expect(last()).toContain(GRAPHS[0].title.en)
  await act(async () => root.unmount())
  spoken.length = 0
  await open()
  await act(async () => find('h1').click())
  expect(spoken).toEqual([UI.en.spokenWelcome(GRAPHS[0].question.en)])
})

it('F says where the sound goes before the microphone starts', async () => {
  const start = vi.fn()
  vi.stubGlobal('SpeechRecognition', class { start() { start() } abort() {} })
  await open()
  await press('x', document.body)
  await press('f')
  expect(last()).toBe(`${VOICE.en.policyBrowser} ${VOICE.en.askEnable}`)
  expect(start).not.toHaveBeenCalled()
  await press('f')
  expect(last()).toBe(VOICE.en.handsOn)
  expect(start).toHaveBeenCalled()
  await press('f')
  expect(last()).toBe(VOICE.en.handsOff)
  expect(find('.mic-off')).toBeNull()
})

it('takes a command without the name right after F', async () => {
  let mic
  vi.stubGlobal('SpeechRecognition', class { start() { mic = this } abort() {} })
  await open()
  await press('f', document.body)
  await press('f')
  await act(async () => {
    mic.onresult({ results: [Object.assign([{ transcript: 'repeat question' }], { isFinal: true })] })
    mic.onend()
  })
  expect(last()).toBe(GRAPHS[0].question.en)
})

it('writes down a spoken answer without sending it, and says what it heard', async () => {
  let mic
  const tutor = vi.spyOn(api, 'tutorTurn')
  vi.stubGlobal('SpeechRecognition', class { start() { mic = this } abort() {} })
  await open()
  await press('f', document.body)
  await press('f')
  const hear = async (transcript) => {
    await vi.waitFor(() => expect(mic).toBeTruthy())
    const now = mic
    mic = null
    await act(async () => {
      now.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] })
      now.onend()
      if (mayContinue(transcript)) { mic = null; await new Promise(done => setTimeout(done, 1600)) } // the app waits for more words
    })
  }
  const before = spoken.length
  await hear('purple elephant')
  expect(spoken).toHaveLength(before)
  expect(find('#answer').value).toBe('')
  await hear('the bus stopped from 4 to 7 minutes')
  expect(find('#answer').value).toBe('the bus stopped from 4 to 7 minutes')
  expect(last()).toContain('say submit answer')
  await hear('no it stopped at 4 minutes') // saying it again replaces it
  expect(find('#answer').value).toBe('no it stopped at 4 minutes')
  expect(tutor).not.toHaveBeenCalled()
})

it('sends the answer when "submit an answer" is said through the Speak button', async () => {
  let mic
  const tutor = vi.spyOn(api, 'tutorTurn').mockResolvedValue({ reply: 'Well done!', level: 0, verdict: 'correct' })
  vi.stubGlobal('SpeechRecognition', class { start() { mic = this } abort() {} })
  await open()
  const speak = async (transcript) => {
    await act(async () => find('.mic').click())
    await act(async () => {
      mic.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] })
      mic.onend()
    })
  }
  await act(async () => find('.launcher').click())
  await speak('the bus stopped from 4 to 7 minutes')
  expect(find('#answer').value).toBe('the bus stopped from 4 to 7 minutes')
  expect(tutor).not.toHaveBeenCalled()
  await speak('Submit an answer')
  expect(tutor).toHaveBeenCalledTimes(1)
  expect(tutor.mock.calls[0][0].answer).toBe('the bus stopped from 4 to 7 minutes')
  await speak('Submit an answer')
  expect(tutor).toHaveBeenCalledTimes(1)
  expect(last()).toBe(UI.en.emptyAnswer)
})

// The Kannada words are what Chrome heard from a real student voice.
it.each([
  ['kn', 'ಎಐ ಧ್ವನಿ ಸಹಾಯಕ ವನ್ನು ಓಪನ್ ಮಾಡಿ', 'ಬಸ್ ನಾಲ್ಕರಿಂದ ಏಳು ನಿಮಿಷದವರೆಗೆ ನಿಂದಿತ್ತು ಏಕೆಂದರೆ ದೂರ ಎರಡು ಕಿಲೋಮೀಟರ್ ಇತ್ತು', 'ನನ್ನ ಉತ್ತರ ಕಳುಹಿಸಿ'],
  ['hi', 'एआई असिस्टेंट खोलो', 'बस 4 से 7 मिनट तक रुकी थी क्योंकि दूरी 2 किलोमीटर थी', 'मेरा उत्तर भेज दो'],
])('answers a question by voice alone in %s', async (lang, openIt, answer, send) => {
  let mic
  const tutor = vi.spyOn(api, 'tutorTurn').mockResolvedValue({ reply: 'ok', level: 0, verdict: 'correct' })
  vi.stubGlobal('SpeechRecognition', class { start() { mic = this } abort() {} })
  await open(lang)
  await press('f', document.body)
  await press('f')
  const hear = async (transcript) => {
    await vi.waitFor(() => expect(mic).toBeTruthy())
    const now = mic
    mic = null
    await act(async () => {
      now.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] })
      now.onend()
      if (mayContinue(transcript)) { mic = null; await new Promise(done => setTimeout(done, 1600)) } // the app waits for more words
    })
  }
  await hear(openIt)
  expect(find('#assistant').hidden).toBe(false)
  await hear(answer)
  expect(find('#answer').value).toBe(answer)
  await hear(answer) // twice: the second time used to be refused
  expect(find('#answer').value).toBe(answer)
  expect(tutor).not.toHaveBeenCalled()
  await hear(send)
  expect(tutor.mock.calls[0][0]).toMatchObject({ lang, answer })
})

it('F twice starts hands-free even when F is the very first key', async () => {
  const start = vi.fn()
  vi.stubGlobal('SpeechRecognition', class { start() { start() } abort() {} })
  await open()
  await press('f', document.body)
  expect(last()).toBe(`${VOICE.en.policyBrowser} ${VOICE.en.askEnable}`)
  expect(start).not.toHaveBeenCalled()
  await press('f')
  expect(last()).toBe(VOICE.en.handsOn)
  expect(start).toHaveBeenCalled()
})

it('reads an answer back before sending it, even when it says “did not”', async () => {
  vi.useFakeTimers()
  let mic
  vi.stubGlobal('SpeechRecognition', class { start() { mic = this } stop() { this.onend?.() } abort() {} })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  const tutor = vi.spyOn(api, 'tutorTurn').mockResolvedValue({ kind: 'hint', reply: 'Listen again.', level: 1 })
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const hear = (transcript) => act(async () => {
    const now = mic
    now.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] })
    now.onend()
    await vi.advanceTimersByTimeAsync(2500)
  })
  await act(async () => root.render(<App lang="en" studentChange={{ current: null }} health={{ tutor: 'gemini' }} />))
  await act(async () => { host.querySelector('.hands .primary').click(); await vi.advanceTimersByTimeAsync(400) })
  await hear('Hey Drishti')
  await hear('the bus moved at a steady speed because the sound did not change')
  expect(host.querySelector('#answer').value).toBe('the bus moved at a steady speed because the sound did not change')
  expect(tutor).not.toHaveBeenCalled()
  await hear('send my answer')
  expect(tutor).toHaveBeenCalledOnce()
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})
