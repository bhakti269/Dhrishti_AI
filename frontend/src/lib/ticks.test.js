import { describe, expect, it } from 'vitest'
import { labelEvery, ticks } from './ticks.js'

const PLOT_WIDTH = 544 // the graph picture's drawing width

describe('tick labels', () => {
  it('writes every label when they fit (the bus graphs)', () => {
    expect(labelEvery(ticks(0, 10, 1), PLOT_WIDTH)).toBe(1)
  })

  it('writes every second year from 1974 to 1992, so years never overlap', () => {
    const years = ticks(1974, 1992, 1)
    const k = labelEvery(years, PLOT_WIDTH)
    expect(k).toBe(2)
    const shown = years.filter((_, i) => i % k === 0)
    expect(shown).toEqual([1974, 1976, 1978, 1980, 1982, 1984, 1986, 1988, 1990, 1992])
  })
})

it('bounds tick generation for malformed legacy graphs', () => {
  expect(ticks(0, 1, 1e-12)).toHaveLength(201)
  expect(ticks(1e15, 1e15 + 1, 1e-9)).toEqual([])
})
