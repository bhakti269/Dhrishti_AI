import { describe, expect, it } from 'vitest'
import { PRACTICE_GRAPH, PRACTICE_STEPS, PRACTICE_WORDS, newPractice, nextPractice, previousPractice, practiceSeen, recordPracticeAction, rememberPractice, loadPlayerPreferences, savePlayerPreferences, loadPreferredLanguage, savePreferredLanguage } from './practice.js'
import { GRAPHS } from '../data/graphs.js'
import { validateTable } from './sonify.js'

describe('local guided practice', () => {
  it('uses an isolated, valid practice graph which is not a lesson', () => {
    expect(validateTable(PRACTICE_GRAPH)).toEqual([])
    expect(GRAPHS).toHaveLength(10)
    expect(GRAPHS.some((g) => g.id === PRACTICE_GRAPH.id)).toBe(false)
    expect(PRACTICE_GRAPH.status).toBe('PRACTICE')
  })

  it('requires actual controls in the correct order and never advances automatically', () => {
    let session = newPractice()
    expect(nextPractice(session)).toBe(session)
    for (const [step, action] of PRACTICE_STEPS.slice(0, 3).entries()) {
      expect(session).toEqual({ step, tried: false })
      expect(recordPracticeAction(session, 'voice')).toBe(session)
      session = recordPracticeAction(session, action)
      expect(session).toEqual({ step, tried: true })
      expect(recordPracticeAction(session, action)).toBe(session)
      session = nextPractice(session)
    }
    expect(session.step).toBe(3)
    expect(nextPractice(session)).toBe(session)
  })

  it('can revisit a step without retaining stale completion', () => {
    const second = nextPractice(recordPracticeAction(newPractice(), 'info'))
    expect(previousPractice(second)).toEqual(newPractice())
    expect(previousPractice(newPractice())).toEqual(newPractice())
    expect(recordPracticeAction(null, 'info')).toBeNull()
    expect(nextPractice(null)).toBeNull()
  })

  it('persists only a seen preference and handles blocked storage', () => {
    const values = new Map()
    const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) }
    expect(practiceSeen(storage)).toBe(false)
    rememberPractice(storage)
    expect(practiceSeen(storage)).toBe(true)
    expect([...values.values()]).toEqual(['yes'])
    const blocked = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } }
    expect(practiceSeen(blocked)).toBe(false)
    expect(() => rememberPractice(blocked)).not.toThrow()
  })

  it('remembers accessibility settings without persisting learner data', () => {
    let value = null
    const storage = { getItem: () => value, setItem: (_key, next) => { value = next } }
    expect(loadPlayerPreferences(storage)).toEqual({ appVoice: true, tableMode: false, slow: false })
    savePlayerPreferences({ appVoice: false, tableMode: true, slow: true, learner: 'L5', lesson: 'bus-a' }, storage)
    expect(JSON.parse(value)).toEqual({ appVoice: false, tableMode: true, slow: true })
    expect(loadPlayerPreferences(storage)).toEqual({ appVoice: false, tableMode: true, slow: true })
    value = '{"appVoice":"false","tableMode":true}'
    expect(loadPlayerPreferences(storage)).toEqual({ appVoice: true, tableMode: true, slow: false })
    value = '{not valid'
    expect(loadPlayerPreferences(storage)).toEqual({ appVoice: true, tableMode: false, slow: false })
  })

  it('restores the chosen supported language and rejects corrupted values', () => {
    let value = null
    const storage = { getItem: () => value, setItem: (_key, next) => { value = next } }
    expect(loadPreferredLanguage(storage)).toBe('en')
    savePreferredLanguage('kn', storage)
    expect(loadPreferredLanguage(storage)).toBe('kn')
    savePreferredLanguage('unsupported', storage)
    expect(loadPreferredLanguage(storage)).toBe('kn')
    value = 'unknown'
    expect(loadPreferredLanguage(storage)).toBe('en')
  })

  it.each(['hi', 'kn'])('contains all learner-facing strings in %s', (lang) => {
    const script = lang === 'hi' ? /[\u0900-\u097f]/ : /[\u0c80-\u0cff]/
    const words = PRACTICE_WORDS[lang]
    expect(Object.keys(words)).toEqual(Object.keys(PRACTICE_WORDS.en))
    expect(words.steps).toHaveLength(PRACTICE_STEPS.length)
    for (const [key, value] of Object.entries(words)) {
      if (key === 'steps') {
        for (const step of value) {
          expect(step.title).toMatch(script)
          expect(step.instruction).toMatch(script)
        }
      } else {
        expect(typeof value === 'function' ? value(1, 4) : value).toMatch(script)
      }
    }
  })
})
