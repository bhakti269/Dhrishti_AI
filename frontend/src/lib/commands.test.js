import { expect, it, vi, afterEach } from 'vitest'
import { command, HELP, meaning, PHRASES } from './commands.js'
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
it('still helps when the name is misheard, but never sends or clears an answer that way', () => {
  for (const name of ['Hey Trishti', 'hey drushti', 'Hi Dhristi', 'Hello Drishtee', 'hey dristy'])
    expect(command(`${name}, submit answer`, false), name).toMatchObject({ action: 'submit answer', wake: true })
  expect(command('interesting repeat question', false)).toMatchObject({ action: 'repeat question', wake: true })
  expect(command('Hey Krishna, play.', false)).toMatchObject({ action: 'play', wake: true })
  expect(command('हे सृष्टि चलाओ', false)).toMatchObject({ action: 'play', wake: true })
  for (const text of ['interesting submit answer', 'Hey Krishna clear answer', 'Hey Krishna', 'they play', 'play', 'repeat question', 'the children like to play'])
    expect(command(text, false), text).toBeNull()
  expect(command('answer repeat question', true)).toMatchObject({ action: 'draft', value: 'repeat question' })
})
it('understands the same command said in different ways', () => {
  const ways = {
    play: ['play the graph', 'can you play the graph please', 'start', 'I want to listen to the graph', 'play it again'],
    pause: ['stop', 'please stop', 'stop the sound', 'wait'],
    'repeat question': ['what is the question', 'read the question', 'question', 'tell me the question again', "what's the question"],
    'describe graph': ['tell me about the graph', 'explain the graph', 'what is this graph', 'graph information', 'describe'],
    'next lesson': ['next graph', 'open another graph', 'go to the next question'],
    next: ['next point', 'go forward', 'read the next value'],
    previous: ['go back', 'previous point'],
    hint: ['give me a hint', 'I need a hint', 'can I get a clue'],
    'submit answer': ['send my answer', 'submit', 'send it'],
    'dictate answer': ['I want to answer', 'answer the question'],
    'stop listening': ['turn off the microphone', 'stop listening'],
    help: ['help me', 'what can I say'],
  }
  for (const [action, phrases] of Object.entries(ways)) for (const phrase of phrases) expect(meaning(phrase), phrase).toBe(action)
  for (const phrase of ['the bus stopped from 4 to 7 minutes', 'first it moved and then it stopped', "don't play", 'do not submit', 'the distance did not change', 'hello'])
    expect(meaning(phrase), phrase).toBeNull()
  expect(command('answer the question', true).action).toBe('dictate answer')
})
it('understands Hindi and Kannada said in natural ways', () => {
  const ways = {
    play: ['ग्राफ़ को चलाओ', 'मुझे ग्राफ़ सुनना है', 'प्ले करो', 'ಗ್ರಾಫ್ ಅನ್ನು ಪ್ಲೇ ಮಾಡಿ', 'ಗ್ರಾಫ್ ಕೇಳಿಸಿ'],
    pause: ['बंद करो', 'ನಿಲ್ಲಿಸಿ'],
    'repeat question': ['सवाल क्या है', 'सवाल फिर से बताओ', 'प्रश्न पढ़ो', 'ಪ್ರಶ್ನೆ ಏನು', 'ಪ್ರಶ್ನೆಯನ್ನು ಓದಿ'],
    'describe graph': ['ग्राफ़ के बारे में बताओ', 'ग्राफ समझाओ', 'ಗ್ರಾಫ್ ಬಗ್ಗೆ ಹೇಳಿ', 'ಗ್ರಾಫ್ ವಿವರಿಸಿ'],
    'next lesson': ['अगला ग्राफ़ खोलो', 'दूसरा ग्राफ़', 'ಮುಂದಿನ ಗ್ರಾಫ್ ತೆರೆಯಿರಿ', 'ಮುಂದಿನ ಪ್ರಶ್ನೆ'],
    'submit answer': ['मेरा उत्तर भेज दो', 'जवाब भेजो', 'सबमिट करो', 'ನನ್ನ ಉತ್ತರ ಕಳುಹಿಸಿ', 'ಸಬ್ಮಿಟ್ ಮಾಡಿ', 'ಉತ್ತರ ಕಳಿಸಿ'],
    'clear answer': ['उत्तर हटा दो', 'ಉತ್ತರ ಅಳಿಸಿ'],
    hint: ['मुझे एक संकेत दो', 'हिंट दो', 'ನನಗೆ ಸುಳಿವು ಬೇಕು', 'ಹಿಂಟ್ ಕೊಡಿ'],
    'open assistant': ['एआई असिस्टेंट खोलो', 'सहायक खोलो', 'ಎಐ ಧ್ವನಿ ಸಹಾಯಕ ವನ್ನು ಓಪನ್ ಮಾಡಿ', 'ಸಹಾಯಕ ತೆರೆಯಿರಿ', 'open the AI voice assistant'],
    help: ['मेरी मदद करो', 'ಸಹಾಯ ಮಾಡಿ'],
    'stop listening': ['माइक बंद करो', 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ'],
  }
  for (const [action, phrases] of Object.entries(ways)) for (const phrase of phrases) {
    expect(meaning(phrase), phrase).toBe(action)
    if (phrase !== 'open the AI voice assistant') expect(command(phrase, true).action, phrase).toBe(action)
  }
  for (const phrase of ['बस 4 से 7 मिनट तक रुकी थी', 'बस रुकी थी', 'दूरी समान रही', 'ಬಸ್ ನಿಂತಿತ್ತು', 'ಬಸ್ ನಾಲ್ಕರಿಂದ ಏಳು ನಿಮಿಷದವರೆಗೆ ನಿಂದಿತ್ತು', 'ದೂರ ಒಂದೇ ಆಗಿತ್ತು'])
    expect(meaning(phrase), phrase).toBeNull()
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

it.each([
  ['Can I hear it?', 'play'], ['Hey Drishti, chalu karo', 'play'],
  ['Ek baar sunao', 'play'], ['Wait, wait!', 'pause'], ['Please stop', 'stop'],
  ['धीरे चलाओ', 'slow speed'], ['ಒಮ್ಮೆ ಕೇಳಿಸು', 'play'], ['Can I get a hint?', 'hint'],
])('handles familiar phrasing locally — %s', (phrase, expected) => {
  expect(command(phrase, true).action).toBe(expected)
})

it('keeps recording a long command and finishes after a quiet second', async () => {
  vi.useFakeTimers()
  try {
    let loud = true
    const close = vi.fn(async () => {})
    const track = { stop: vi.fn() }
    vi.stubGlobal('window', { AudioContext: class {
      state = 'running'
      close = close
      createMediaStreamSource() { return { connect: vi.fn() } }
      createAnalyser() {
        return { fftSize: 64, getFloatTimeDomainData: data => data.fill(loud ? 0.05 : 0) }
      }
    } })
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } })
    vi.stubGlobal('MediaRecorder', class {
      mimeType = 'audio/webm'
      start() { this.state = 'recording' }
      stop() { this.ondataavailable({data:new Blob(['sample'])}); this.onstop() }
    })
    const transcribe = vi.spyOn(api, 'transcribe').mockResolvedValue({text:'play then hint'})
    const onText = vi.fn()
    listen('en', { mode:'local', commands:true, onText, onEnd:vi.fn() })
    await vi.advanceTimersByTimeAsync(6500)
    expect(transcribe).not.toHaveBeenCalled()
    loud = false
    await vi.advanceTimersByTimeAsync(1100)
    expect(onText).toHaveBeenCalledWith('play then hint')
    expect(close).toHaveBeenCalledTimes(1)
    expect(track.stop).toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})

it('never treats a quoted classroom instruction as a wake phrase', () => {
  for (const text of ['Somebody said next lesson', 'try table mode', 'hey everyone next lesson']) {
    expect(command(text, false)).toBeNull()
  }
  for (const text of ['wait a moment', 'stop the audio', 'hold it there']) expect(meaning(text)).toBe('pause')
  expect(meaning('when did the bus stop')).toBeNull()
})
