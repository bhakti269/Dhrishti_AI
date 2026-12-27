import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { restingRobot, robotPose } from './robot.js'

const tutor = (more = {}) => ({ turns: [], busy: false, error: null, ...more })
const reply = (verdict) => [{ role: 'student', text: 'a' }, { role: 'tutor', text: 'b', verdict }]

describe('the robot', () => {
  it.each([
    ['welcome', tutor(), false],
    ['listen', tutor({ turns: reply('correct') }), true],
    ['think', tutor({ turns: reply('correct'), busy: true }), false],
    ['celebrate', tutor({ turns: reply('correct') }), false],
    ['explain', tutor({ turns: reply('partly') }), false],
    ['explain', tutor({ turns: reply('not_yet') }), false],
    ['explain', tutor({ turns: reply(undefined) }), false],
    ['welcome', tutor({ turns: reply('correct'), error: 'tutorDown' }), false],
  ])('shows %s', (pose, state, listening) => {
    expect(robotPose(state, listening)).toBe(pose)
    expect(existsSync(new URL(`../../public/robot/${pose}.webp`, import.meta.url))).toBe(true)
  })
})

describe('the robot on its button', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([['moving', false], ['welcome', true]])('is %s when less motion is %s', (picture, matches) => {
    vi.stubGlobal('matchMedia', () => ({ matches }))
    expect(restingRobot()).toBe(picture)
    expect(existsSync(new URL(`../../public/robot/${picture}.webp`, import.meta.url))).toBe(true)
  })
})
