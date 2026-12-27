import { describe, expect, it } from 'vitest'
import { AudioEngine } from './audioEngine.js'
import { PAN_WIDTH, panAtX, withFrequencies } from './sonify.js'
import { GRAPHS } from '../data/graphs.js'

const notes = withFrequencies(GRAPHS.find((g) => g.id === 'bus-a').points) // 0 to 9 minutes

// A stand-in for the browser's audio that remembers every node and setting.
class FakeParam {
  constructor() {
    this.value = 0
    this.calls = []
  }
  setValueAtTime(value, time) { this.calls.push(['set', value, time]) }
  linearRampToValueAtTime(value, time) { this.calls.push(['ramp', value, time]) }
  exponentialRampToValueAtTime(value, time) { this.calls.push(['glide', value, time]) }
}

function fakeAudio({ stereo = true } = {}) {
  const made = { oscillators: [], panners: [] }
  const node = (extra) => ({
    outputs: [],
    connect(next) {
      this.outputs.push(next)
      return next
    },
    ...extra,
  })
  const ctx = {
    state: 'running',
    currentTime: 10,
    destination: node({ name: 'speakers' }),
    createGain: () => node({ gain: new FakeParam() }),
    createOscillator() {
      const osc = node({ frequency: new FakeParam(), start(t) { this.startsAt = t }, stop() {} })
      made.oscillators.push(osc)
      return osc
    },
  }
  if (stereo) {
    ctx.createStereoPanner = () => {
      const panner = node({ pan: new FakeParam() })
      made.panners.push(panner)
      return panner
    }
  }
  return { ctx, made }
}

function engineWith(audio) {
  const engine = new AudioEngine()
  engine.ctx = audio.ctx
  return engine
}

function reaches(node, target) {
  return node === target || (node.outputs ?? []).some((next) => reaches(next, target))
}

const play = (engine, fromX, toX) =>
  engine.play({ notes, fromX, toX, secondsPerUnit: 1, tickStep: 1 })

describe('stereo sound', () => {
  it('moves the graph evenly from left to right in the time it plays', () => {
    const audio = fakeAudio()
    play(engineWith(audio), 0, 9)
    const [[, from, startsAt], [kind, to, endsAt], ...more] = audio.made.panners[0].pan.calls
    expect([from, to, kind]).toEqual([-PAN_WIDTH, PAN_WIDTH, 'ramp'])
    expect(startsAt).toBe(audio.made.oscillators[0].startsAt)
    expect(endsAt - startsAt).toBeCloseTo(9, 6)
    expect(more).toEqual([])
  })

  it('plays a section at its own place in the whole graph', () => {
    const audio = fakeAudio()
    play(engineWith(audio), 4, 7)
    const [[, from], [, to]] = audio.made.panners[0].pan.calls
    expect(from).toBeCloseTo(panAtX(notes, 4), 6)
    expect(to).toBeCloseTo(panAtX(notes, 7), 6)
  })

  it('puts each click where the note is at that time', () => {
    const audio = fakeAudio()
    play(engineWith(audio), 0, 9)
    const clicks = audio.made.panners.slice(1).map((p) => p.pan.value)
    expect(clicks).toHaveLength(10)
    clicks.forEach((pan, minute) => expect(pan).toBeCloseTo(panAtX(notes, minute), 6))
  })

  it('plays a single reading at its place, and in the middle by default', () => {
    const audio = fakeAudio()
    const engine = engineWith(audio)
    engine.playTone(440, panAtX(notes, 9))
    engine.playTone(440)
    expect(audio.made.panners.map((p) => p.pan.value)).toEqual([PAN_WIDTH, 0])
  })

  it.each([true, false])('sends every sound to the speakers (panner available: %s)', (stereo) => {
    const audio = fakeAudio({ stereo })
    const engine = engineWith(audio)
    play(engine, 0, 9)
    engine.playTone(440, 0.5)
    expect(audio.made.oscillators).toHaveLength(12) // the note, ten clicks, one tone
    audio.made.oscillators.forEach((osc) => expect(reaches(osc, audio.ctx.destination)).toBe(true))
  })
})
