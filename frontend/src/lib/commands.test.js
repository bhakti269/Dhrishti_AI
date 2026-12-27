import { expect, it, vi, afterEach } from 'vitest'
import { command, HELP, PHRASES } from './commands.js'
import { VOICE } from './voiceWords.js'
import { listen } from './listen.js'
import { api } from './api.js'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('requires a wake phrase and separates draft text from actions', () => {
  expect(command('submit answer', false)).toBeNull()
  expect(command('Hey Drishti, play graph.', false).action).toBe('play graph')
  expect(command('Hi Dristi', false).action).toBe('wake')
  expect(command('Answer Submit answer', true)).toEqual({ action: 'draft', wake: false, value: 'Submit answer' })
})
it('understands every Hindi and Kannada phrase, and the help reads out each command', () => {
  expect(Object.keys(PHRASES.kn).sort()).toEqual(Object.keys(PHRASES.hi).sort())
  for (const lang of ['hi', 'kn']) {
    const said = new Set()
    for (const [action, phrases] of Object.entries(PHRASES[lang])) {
      expect(HELP[lang]).toContain(phrases[0])
      for (const phrase of phrases) {
        expect(command(phrase, true).action, phrase).toBe(action)
        expect(said.has(phrase), phrase).toBe(false)
        said.add(phrase)
      }
    }
  }
  expect(command('सुनना बंद करो', false)).toBeNull()
  expect(command('हे दृष्टि, चलाओ।', false)).toMatchObject({ action: 'play', wake: true })
  expect(command('ಹೇ ದೃಷ್ಟಿ, ಪ್ಲೇ ಮಾಡಿ.', false)).toMatchObject({ action: 'play', wake: true })
})
it('accepts Hindi spelled without the dot, and opens a lesson by number', () => {
  expect(command('उत्तर पढो', true).action).toBe('read answer')
  expect(command('चलाएं', true).action).toBe('play')
  for (const text of ['पाठ दो', 'पाठ २ खोलो', 'ಪಾಠ ಎರಡು', 'ಪಾಠ 2 ತೆರೆಯಿರಿ'])
    expect(command(text, true).action, text).toBe('open lesson 2')
})
it('drafts a Hindi or Kannada answer but never sends it', () => {
  expect(command('उत्तर चार से सात मिनट', true)).toEqual({ action: 'draft', wake: false, value: 'चार से सात मिनट' })
  expect(command('ಉತ್ತರ ನಾಲ್ಕು ನಿಮಿಷ', true)).toEqual({ action: 'draft', wake: false, value: 'ನಾಲ್ಕು ನಿಮಿಷ' })
  expect(command('उत्तर भेजो', true).action).toBe('submit answer')
})
it('has every voice control text in all three languages', () => {
  const script = { hi: /[\u0900-\u097f]/, kn: /[\u0c80-\u0cff]/ }
  for (const lang of ['hi', 'kn']) {
    expect(Object.keys(VOICE[lang])).toEqual(Object.keys(VOICE.en))
    for (const [name, text] of Object.entries(VOICE[lang])) expect(text, name).toMatch(script[lang])
  }
})
it('ends once on browser speech failure', async () => {
  vi.stubGlobal('window', { SpeechRecognition: class {
    start() { this.onerror({error:'network'}); this.onend() }
  } })
  const end = vi.fn()
  const stop = listen('en', {onEnd:end})
  await vi.waitFor(() => expect(end).toHaveBeenCalledWith('listenNetwork'))
  stop.cancel()
  expect(end).toHaveBeenCalledTimes(1)
})
it('uses the local recorder without browser speech and releases the microphone', async () => {
  const track = {stop:vi.fn()}
  vi.stubGlobal('navigator', {mediaDevices:{getUserMedia:async () => ({getTracks:()=>[track]})}})
  vi.stubGlobal('MediaRecorder', class {
    mimeType = 'audio/webm'
    start() { this.state='recording' }
    stop() { this.ondataavailable({data:new Blob(['sample'])}); this.onstop() }
  })
  vi.spyOn(api,'transcribe').mockResolvedValue({text:'four'})
  const onText = vi.fn()
  const stop = listen('en', {mode:'local', onText, onEnd:vi.fn()})
  await new Promise(resolve => setTimeout(resolve, 0))
  stop()
  await vi.waitFor(() => expect(onText).toHaveBeenCalledWith('four'))
  expect(track.stop).toHaveBeenCalled()
})
