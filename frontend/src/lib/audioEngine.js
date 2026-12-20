// Plays graph notes with the browser's built-in Web Audio API.
// No network is needed: everything runs on the student's device.
import { freqAtX, tickXs } from './sonify.js'

const VOLUME = 0.25
const FADE = 0.03 // seconds, avoids clicks at start and end

export class AudioEngine {
  constructor() {
    this.ctx = null
    this.run = null // the playback in progress
    this.extraNodes = [] // tick clicks and single tones
  }

  context() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext
      this.ctx = new Ctx()
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
    return this.ctx
  }

  // Play the line from fromX to toX. One x unit lasts secondsPerUnit seconds.
  play({ notes, fromX, toX, secondsPerUnit, tickStep, onEnd }) {
    this.stop()
    const ctx = this.context()
    const start = ctx.currentTime + 0.05
    const at = (x) => start + (x - fromX) * secondsPerUnit
    const end = at(toX)

    const osc = ctx.createOscillator()
    osc.type = 'sine'
    const gain = ctx.createGain()
    osc.connect(gain).connect(ctx.destination)

    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(VOLUME, start + FADE)
    gain.gain.setValueAtTime(VOLUME, Math.max(start + FADE, end - FADE))
    gain.gain.linearRampToValueAtTime(0, end)

    // Exact pitch at every reading, gliding evenly in between.
    osc.frequency.setValueAtTime(freqAtX(notes, fromX), start)
    notes
      .filter((n) => n.x > fromX && n.x <= toX)
      .forEach((n) => osc.frequency.exponentialRampToValueAtTime(n.freq, at(n.x)))
    if (!notes.some((n) => n.x === toX)) {
      osc.frequency.exponentialRampToValueAtTime(freqAtX(notes, toX), end)
    }

    osc.start(start)
    osc.stop(end + 0.01)

    tickXs(fromX, toX, tickStep).forEach((x) => this.click(ctx, at(x)))

    const run = { osc, start, fromX, toX, secondsPerUnit }
    this.run = run
    osc.onended = () => {
      if (this.run === run) {
        this.run = null
        onEnd?.()
      }
    }
  }

  // A soft click that marks one unit on the time axis.
  click(ctx, time) {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = 1400
    const gain = ctx.createGain()
    osc.connect(gain).connect(ctx.destination)
    gain.gain.setValueAtTime(0.07, time)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03)
    osc.start(time)
    osc.stop(time + 0.04)
    this.extraNodes.push(osc)
  }

  // One short note, used when the student steps to a reading.
  playTone(freq, duration = 0.35) {
    this.stop()
    const ctx = this.context()
    const start = ctx.currentTime + 0.02
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    const gain = ctx.createGain()
    osc.connect(gain).connect(ctx.destination)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(VOLUME, start + FADE)
    gain.gain.setValueAtTime(VOLUME, start + duration - FADE)
    gain.gain.linearRampToValueAtTime(0, start + duration)
    osc.start(start)
    osc.stop(start + duration + 0.01)
    this.extraNodes.push(osc)
  }

  // Where the playback is now, in graph units (null when nothing plays).
  currentX() {
    if (!this.run || !this.ctx) return null
    const { start, fromX, toX, secondsPerUnit } = this.run
    const x = fromX + (this.ctx.currentTime - start) / secondsPerUnit
    return Math.min(Math.max(x, fromX), toX)
  }

  // Stop everything. Returns where the playback was, or null.
  stop() {
    const x = this.currentX()
    const run = this.run
    this.run = null
    const nodes = [...this.extraNodes, ...(run ? [run.osc] : [])]
    this.extraNodes = []
    nodes.forEach((node) => {
      try {
        node.stop()
      } catch {
        // already stopped
      }
    })
    return x
  }
}
