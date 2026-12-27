import { describe, expect, it } from 'vitest'
import {
  contrastAvailable,
  contrastVersion,
  detectSegments,
  freqAtX,
  PAN_WIDTH,
  panAtX,
  tickXs,
  validateTable,
  valueRange,
  valueToFrequency,
  withFrequencies,
} from './sonify.js'
import { describeGraph, describePoint } from './words.js'
import { GRAPHS } from '../data/graphs.js'

const busA = GRAPHS.find((g) => g.id === 'bus-a')

describe('valueToFrequency', () => {
  it('maps the bus readings to the frequencies in our research pack', () => {
    const { min, max } = valueRange(busA.points)
    expect(valueToFrequency(0, min, max)).toBeCloseTo(220.0, 1)
    expect(valueToFrequency(1, min, max)).toBeCloseTo(349.2, 1)
    expect(valueToFrequency(2, min, max)).toBeCloseTo(554.4, 1)
    expect(valueToFrequency(3, min, max)).toBeCloseTo(880.0, 1)
  })

  it('gives the same note for the same value (a stop sounds steady)', () => {
    const notes = withFrequencies(busA.points)
    expect(notes[2].freq).toBe(notes[3].freq) // 4 min and 7 min, both 2 km
  })

  it('uses the base note when every value is the same', () => {
    expect(valueToFrequency(5, 5, 5)).toBe(220)
  })
})

describe('freqAtX', () => {
  const notes = withFrequencies(busA.points)

  it('stays steady across the flat part', () => {
    expect(freqAtX(notes, 5.5)).toBeCloseTo(notes[2].freq, 6)
  })

  it('glides evenly in semitones between readings', () => {
    // Halfway between 220 Hz and 349.2 Hz in pitch is their geometric mean.
    expect(freqAtX(notes, 1)).toBeCloseTo(Math.sqrt(220 * notes[1].freq), 6)
  })

  it('holds the first and last note outside the readings', () => {
    expect(freqAtX(notes, -1)).toBe(notes[0].freq)
    expect(freqAtX(notes, 20)).toBe(notes[4].freq)
  })
})

describe('panAtX', () => {
  const notes = withFrequencies(busA.points) // 0 to 9 minutes

  it('goes from left to right with time, not with the value', () => {
    expect(panAtX(notes, 0)).toBe(-PAN_WIDTH)
    expect(panAtX(notes, 4.5)).toBeCloseTo(0, 6)
    expect(panAtX(notes, 9)).toBeCloseTo(PAN_WIDTH, 6)
    // The bus is stopped from 4 to 7 minutes, but time still passes.
    expect(panAtX(notes, 7)).toBeGreaterThan(panAtX(notes, 4))
  })

  it('never leaves one ear silent, so one earbud is enough', () => {
    expect(PAN_WIDTH).toBeLessThan(1)
    expect(panAtX(notes, -5)).toBe(-PAN_WIDTH)
    expect(panAtX(notes, 50)).toBeCloseTo(PAN_WIDTH, 6)
  })

  it('stays in the middle when there is only one time', () => {
    expect(panAtX([{ x: 3, y: 1 }], 3)).toBe(0)
  })
})

describe('tickXs', () => {
  it('marks every minute from 0 to 9', () => {
    expect(tickXs(0, 9, 1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('starts at the next whole tick inside a section', () => {
    expect(tickXs(2.5, 5, 1)).toEqual([3, 4, 5])
  })

  it('returns nothing for a bad step', () => {
    expect(tickXs(0, 9, 0)).toEqual([])
  })
})

describe('detectSegments', () => {
  it('finds the stop of bus A from minute 4 to 7', () => {
    const kinds = detectSegments(busA.points).map((s) => [s.fromX, s.toX, s.kind])
    expect(kinds).toEqual([
      [0, 2, 'rising'],
      [2, 4, 'rising'],
      [4, 7, 'flat'],
      [7, 9, 'rising'],
    ])
  })

  it('computes the speed of each part', () => {
    const rates = detectSegments(busA.points).map((s) => s.rate)
    expect(rates).toEqual([0.5, 0.5, 0, 0.5])
  })
})

describe('validateTable', () => {
  it('passes all ten motion lessons', () => {
    expect(GRAPHS).toHaveLength(10)
    GRAPHS.forEach((g) => expect(validateTable(g)).toEqual([]))
  })

  it.each(GRAPHS.map((g) => [g.id, g]))('can explore every reading and flat interval in %s', (_id, graph) => {
    const notes = withFrequencies(graph.points)
    for (const note of notes) {
      expect(Number.isFinite(note.freq)).toBe(true)
      expect(freqAtX(notes, note.x)).toBeCloseTo(note.freq, 6)
      for (const lang of ['en', 'hi', 'kn']) {
        expect(describePoint(note, graph, lang)).toBeTruthy()
      }
    }
    for (const segment of detectSegments(graph.points)) {
      if (segment.kind === 'flat') {
        expect(freqAtX(notes, segment.fromX)).toBeCloseTo(freqAtX(notes, segment.toX), 6)
      }
    }
  })

  it('flags a value outside the axis', () => {
    const bad = { ...busA, points: [{ x: 0, y: 0 }, { x: 2, y: 9 }] }
    expect(validateTable(bad)[0]).toMatch(/outside the y axis/)
  })

  it('flags time going backwards', () => {
    const bad = { ...busA, points: [{ x: 4, y: 2 }, { x: 2, y: 1 }] }
    expect(validateTable(bad)[0]).toMatch(/must be larger/)
  })

  it('flags a missing unit', () => {
    const bad = { ...busA, y_axis: { ...busA.y_axis, unit: '' } }
    expect(validateTable(bad)).toContain('The y axis has no unit.')
  })
})

describe('words', () => {
  it('reads a reading in English, with singular and plural units', () => {
    expect(describePoint({ x: 4, y: 2 }, busA, 'en')).toBe('4 minutes, 2 kilometres')
    expect(describePoint({ x: 1, y: 1 }, busA, 'en')).toBe('1 minute, 1 kilometre')
  })

  it('reads a reading in Hindi', () => {
    expect(describePoint({ x: 7, y: 2 }, busA, 'hi')).toBe('7 मिनट, 2 किलोमीटर')
  })

  it('never gives away the answer in the graph description', () => {
    const text = describeGraph(busA, 'en').toLowerCase()
    expect(text).not.toMatch(/stop|flat|steady|constant/)
  })

  it('says what left to right means, in every language', () => {
    expect(describeGraph(busA, 'en')).toContain('Left to right is time.')
    expect(describeGraph(busA, 'hi')).toContain('बाएँ से दाएँ: समय')
    expect(describeGraph(busA, 'kn')).toContain('ಎಡದಿಂದ ಬಲಕ್ಕೆ: ಸಮಯ')
  })
})

describe('steady version to compare', () => {
  const busA = GRAPHS[0].points
  const busB = GRAPHS[1].points

  it('is offered for bus A but not for the already steady bus B', () => {
    expect(contrastAvailable(busA)).toBe(true)
    expect(contrastAvailable(busB)).toBe(false)
  })

  it('is not offered for a line that goes back down', () => {
    const trip = [{ x: 0, y: 0 }, { x: 10, y: 400 }, { x: 30, y: 400 }, { x: 40, y: 0 }]
    expect(contrastAvailable(trip)).toBe(false)
  })

  it('keeps the start, the end and the times, and climbs evenly', () => {
    const steady = contrastVersion(busA)
    expect(steady.map((p) => p.x)).toEqual([0, 2, 4, 7, 9])
    expect(steady[0].y).toBe(0)
    expect(steady[4].y).toBe(3)
    expect(contrastAvailable(steady)).toBe(false) // it is steady now
  })

  it('uses the same notes for the start and end as the real graph', () => {
    const real = withFrequencies(busA)
    const steady = withFrequencies(contrastVersion(busA))
    expect(steady[0].freq).toBe(real[0].freq)
    expect(steady[4].freq).toBe(real[4].freq)
  })
})

it('bounds audio tick generation for malformed legacy graphs', () => {
  expect(tickXs(0, 1, 1e-12)).toHaveLength(201)
  expect(tickXs(1e15, 1e15 + 1, 1e-9)).toEqual([])
})
