import { describe, expect, it } from 'vitest'
import { GRAPHS } from '../data/graphs.js'
import { formatSeconds } from './pilot.js'
import { KEY_GROUPS, LANGUAGES, TOUCH, UI, describeGraph, describePoint, describeTable, nextLanguage } from './words.js'

const SCRIPT = { hi: /[\u0900-\u097f]/, kn: /[\u0c80-\u0cff]/ }
const OTHER = { hi: SCRIPT.kn, kn: SCRIPT.hi }

// Every text in an object as [name, text]. Texts made by a function are made with 1.
function textsOf(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) => {
    if (typeof value === 'function') return [[`${prefix}${key}`, value(1, 1)]]
    if (typeof value === 'object') return textsOf(value, `${prefix}${key}.`)
    return [[`${prefix}${key}`, value]]
  })
}
const isKeyName = (name) => /^keys\.\d+\.0$/.test(name) // "Space", "R"
const ownNoVoice = (name) => name.startsWith('noVoice.') // each language only needs its own

describe('the student page in three languages', () => {
  it.each(['hi', 'kn'])('has every text in %s, in its own script', (lang) => {
    const names = (l) => textsOf(UI[l]).map(([name]) => name).filter((n) => !ownNoVoice(n))
    expect(names(lang).sort()).toEqual(names('en').sort())
    for (const [name, text] of textsOf(UI[lang])) {
      if (!isKeyName(name)) expect(text, name).toMatch(SCRIPT[lang])
      expect(text, name).not.toMatch(OTHER[lang])
    }
  })

  it('has messages for a phone that never name a key', () => {
    for (const { code } of LANGUAGES) {
      expect(Object.keys(TOUCH[code])).toEqual(Object.keys(TOUCH.en))
      for (const [name, text] of textsOf(TOUCH[code])) {
        expect(name in UI.en, name).toBe(true)
        expect(text, name).not.toMatch(/Space|Enter|Press|\b[A-Z]\b/)
        if (code !== 'en') expect(text, name).toMatch(SCRIPT[code])
      }
      // The buttons it names are called that on the page
      expect(TOUCH[code].welcome).toContain(UI[code].info)
      expect(TOUCH[code].welcome).toContain(UI[code].play)
    }
  })

  it('can say in the language and in English that a voice is missing', () => {
    for (const { code } of LANGUAGES.filter((l) => l.code !== 'en')) {
      expect(UI.en.noVoice[code]).toBeTruthy()
      expect(UI[code].noVoice[code]).toBeTruthy()
    }
  })

  it('shows every key once, in the same group in every language', () => {
    for (const { code } of LANGUAGES) {
      const { keys } = UI[code]
      expect(KEY_GROUPS.flatMap((g) => keys.slice(g.from, g.to))).toEqual(keys)
      const groups = KEY_GROUPS.map((g) => keys.slice(g.from, g.to).map(([key]) => key[0]).join(''))
      expect(groups).toEqual(['SIQN←H', '[R', 'SLVT', 'AMHCFJ'])
    }
  })

  it('goes through the languages and back to English', () => {
    expect(['en', 'hi', 'kn'].map(nextLanguage)).toEqual(['hi', 'kn', 'en'])
  })

  it('has the sample graphs in every language', () => {
    for (const g of GRAPHS) {
      for (const text of [g.title, g.question, g.x_axis.label, g.y_axis.label]) {
        expect(text.hi).toMatch(SCRIPT.hi)
        expect(text.kn).toMatch(SCRIPT.kn)
      }
    }
  })

  it('reads a graph in Kannada', () => {
    const busA = GRAPHS[0]
    expect(describePoint({ x: 7, y: 2 }, busA, 'kn')).toBe('7 ನಿಮಿಷ, 2 ಕಿಲೋಮೀಟರ್')
    expect(describeTable(busA, 'kn')).toContain('ಸಮಯ ಮತ್ತು ದೂರ: 0 ನಿಮಿಷ, 0 ಕಿಲೋಮೀಟರ್.')
    expect(describeGraph(busA, 'kn')).toContain('ಒಟ್ಟು 5 ರೀಡಿಂಗ್')
    expect(formatSeconds(83.4, 'kn')).toBe('1 ನಿಮಿಷ 23 ಸೆಕೆಂಡ್')
  })

  it('never gives away the answer in the Kannada description', () => {
    expect(describeGraph(GRAPHS[0], 'kn')).not.toMatch(/ನಿಂತ|ಒಂದೇ|ಸ್ಥಿರ/)
  })
})
