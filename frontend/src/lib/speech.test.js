import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api.js'
import { hasVoice, retryVoices, setBackendVoices, speak, stopSpeaking } from './speech.js'

const voice = (lang, localService) => ({ lang, localService, name: `${lang} ${localService ? 'device' : 'online'}` })
let said // every utterance given to the browser

beforeEach(() => {
  said = []
  vi.stubGlobal('window', {
    speechSynthesis: {
      getVoices: () => [voice('en-US', true), voice('en-IN', false), voice('kn-IN', false)],
      cancel: () => {},
      speak: (u) => said.push(u),
    },
  })
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(text) {
        this.text = text
      }
    },
  )
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  retryVoices()
  setBackendVoices([])
})
afterEach(() => {
  stopSpeaking()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("the backend's voice", () => {
  let sounds
  const settle = () => new Promise((resolve) => setTimeout(resolve))

  beforeEach(() => {
    sounds = []
    setBackendVoices(['kn'])
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:sound')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.stubGlobal(
      'Audio',
      class {
        constructor() {
          this.play = vi.fn(async () => {})
          this.pause = vi.fn()
          sounds.push(this)
        }
      },
    )
  })

  it('speaks when the browser has no voice, as in Chrome', async () => {
    window.speechSynthesis.getVoices = () => [voice('en-US', true)]
    const speech = vi.spyOn(api, 'speech').mockResolvedValue('sound')
    const onEnd = vi.fn()
    expect(hasVoice('kn')).toBe(true)
    speak('ದೂರ', 'kn', { onEnd })
    await settle()
    expect(speech).toHaveBeenCalledWith('ದೂರ', 'kn', expect.any(AbortSignal))
    expect(sounds[0].play).toHaveBeenCalledOnce()
    sounds[0].onended()
    await settle()
    expect(onEnd).toHaveBeenCalledOnce()
    expect(said).toEqual([])
  })

  it('aborts prefetched sentences, releases audio and suppresses late completion', async () => {
    window.speechSynthesis.getVoices = () => [voice('en-US', true)]
    const speech = vi.spyOn(api, 'speech').mockResolvedValue('sound')
    const onEnd = vi.fn()
    speak('ದೂರ 97.22 ಇದೆ. ಸಮಯ ಎಷ್ಟು?', 'kn', { onEnd })
    await settle()
    stopSpeaking()
    expect(speech.mock.calls[1][2].aborted).toBe(true)
    await settle()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:sound')
    expect(sounds[0].pause).toHaveBeenCalledOnce()
    expect(sounds).toHaveLength(1)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it('speaks a long message sentence by sentence', async () => {
    window.speechSynthesis.getVoices = () => [voice('en-US', true)]
    const speech = vi.spyOn(api, 'speech').mockResolvedValue('sound')
    const onEnd = vi.fn()
    speak('ದೂರ 97.22 ಇದೆ. ಸಮಯ ಎಷ್ಟು?', 'kn', { onEnd })
    await settle()
    expect(speech.mock.calls.map(([text]) => text)).toEqual(['ದೂರ 97.22 ಇದೆ.', 'ಸಮಯ ಎಷ್ಟು?'])
    expect(sounds).toHaveLength(1) // the second waits for the first to end
    sounds[0].onended()
    await settle()
    expect(sounds).toHaveLength(2)
    expect(onEnd).not.toHaveBeenCalled()
    sounds[1].onended()
    await settle()
    expect(onEnd).toHaveBeenCalledOnce()
  })

  it('takes over when the online voice fails, and stops for a newer message', async () => {
    vi.spyOn(api, 'speech').mockResolvedValue('sound')
    speak('ದೂರ', 'kn')
    said[0].onerror({ error: 'synthesis-failed' })
    await settle()
    expect(sounds).toHaveLength(1)
    speak('Distance', 'en')
    expect(sounds[0].pause).toHaveBeenCalled()
  })

  it('does not play a sound that arrives after a newer message', async () => {
    window.speechSynthesis.getVoices = () => [voice('en-US', true)]
    vi.spyOn(api, 'speech').mockResolvedValue('sound')
    speak('ದೂರ', 'kn')
    stopSpeaking()
    await settle()
    expect(sounds).toEqual([])
  })

  it('leaves it to English when the backend cannot speak either', async () => {
    window.speechSynthesis.getVoices = () => [voice('en-US', true)]
    vi.spyOn(api, 'speech').mockRejectedValue(new Error('down'))
    const onFail = vi.fn()
    speak('ದೂರ', 'kn', { onFail })
    await settle()
    expect(onFail).toHaveBeenCalledOnce()
    expect(hasVoice('kn')).toBe(false)
  })
})

describe('speak', () => {
  it('uses the voice of the language', () => {
    speak('ದೂರ', 'kn')
    expect(said[0].voice.lang).toBe('kn-IN')
    expect(said[0].lang).toBe('kn-IN')
    expect(hasVoice('hi')).toBe(false)
  })

  it('is told when an online voice fails, and does not use online voices again', () => {
    const onFail = vi.fn()
    speak('ದೂರ', 'kn', { onFail })
    said[0].onerror({ error: 'synthesis-failed' })
    expect(onFail).toHaveBeenCalledOnce()
    expect(hasVoice('kn')).toBe(false)
    speak('Distance', 'en')
    expect(said[1].voice.name).toBe('en-US device')
    retryVoices()
    expect(hasVoice('kn')).toBe(true)
  })

  it('says it again with a voice on the device when there is one', () => {
    const onFail = vi.fn()
    speak('Distance', 'en', { onFail })
    expect(said[0].voice.name).toBe('en-IN online')
    said[0].onerror({ error: 'network' })
    expect(said[1].text).toBe('Distance')
    expect(said[1].voice.name).toBe('en-US device')
    expect(onFail).not.toHaveBeenCalled()
  })

  it('stays quiet when a newer message or a stop took over', () => {
    const onFail = vi.fn()
    speak('one', 'kn', { onFail })
    speak('two', 'kn', { onFail })
    said[0].onerror({ error: 'interrupted' })
    said[0].onerror({ error: 'synthesis-failed' })
    stopSpeaking()
    said[1].onerror({ error: 'synthesis-failed' })
    expect(onFail).not.toHaveBeenCalled()
    expect(hasVoice('kn')).toBe(true)
  })

  it('still carries on when nothing can speak', () => {
    const onEnd = vi.fn()
    speak('Distance', 'en', { onEnd })
    said[0].onerror({ error: 'network' })
    said[1].onerror({ error: 'synthesis-failed' })
    expect(onEnd).toHaveBeenCalledOnce()
  })
})

it('slows one requested replay without changing the next utterance', () => {
  speak('Again', 'en', { rate: 0.72 })
  speak('Next', 'en')
  expect(said.map(u => u.rate)).toEqual([0.72, 0.95])
})
