import { describe, expect, it } from 'vitest'
import { errorKeyFor } from './listen.js'
import { UI } from './words.js'

describe('errorKeyFor', () => {
  it('gives a clear message key for each browser error', () => {
    expect(errorKeyFor('not-allowed')).toBe('micBlocked')
    expect(errorKeyFor('service-not-allowed')).toBe('micBlocked')
    expect(errorKeyFor('audio-capture')).toBe('noMic')
    expect(errorKeyFor('no-speech')).toBe('noSpeech')
    expect(errorKeyFor('network')).toBe('listenNetwork')
    expect(errorKeyFor('language-not-supported')).toBe('listenLanguage')
  })

  it('ignores a stop we asked for, and falls back for unknown codes', () => {
    expect(errorKeyFor('aborted')).toBeNull()
    expect(errorKeyFor('something-new')).toBe('listenFailed')
  })

  it('has every message in English, Hindi and Kannada', () => {
    const codes = ['not-allowed', 'audio-capture', 'no-speech', 'network', 'language-not-supported', 'x']
    for (const code of codes) {
      const key = errorKeyFor(code)
      expect(typeof UI.en[key]).toBe('string')
      expect(typeof UI.hi[key]).toBe('string')
      expect(typeof UI.kn[key]).toBe('string')
    }
  })
})
