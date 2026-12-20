// Graph-to-sound logic. This is ordinary deterministic code, not AI:
// the same table always gives exactly the same sound.

export const BASE_FREQ = 220 // Hz, the lowest note (A3)
export const SEMITONE_RANGE = 24 // two octaves: 220 Hz to 880 Hz

// The lowest and highest value in the table. The pitch range is spread
// over the values that actually occur, so every change is easy to hear.
export function valueRange(points) {
  const ys = points.map((p) => p.y)
  return { min: Math.min(...ys), max: Math.max(...ys) }
}

// Map a value to a frequency in equal musical steps. People hear pitch on a
// logarithmic scale, so equal data steps must be equal semitone steps.
export function valueToFrequency(y, min, max) {
  if (max === min) return BASE_FREQ
  const clamped = Math.min(Math.max(y, min), max)
  const semitones = (SEMITONE_RANGE * (clamped - min)) / (max - min)
  return BASE_FREQ * 2 ** (semitones / 12)
}

// Each reading with its frequency.
export function withFrequencies(points) {
  const { min, max } = valueRange(points)
  return points.map((p) => ({ ...p, freq: valueToFrequency(p.y, min, max) }))
}

// The frequency heard at any time x between two readings. The audio engine
// glides exponentially between notes, so the pitch moves evenly in semitones.
export function freqAtX(notes, x) {
  if (x <= notes[0].x) return notes[0].freq
  const last = notes[notes.length - 1]
  if (x >= last.x) return last.freq
  for (let i = 0; i < notes.length - 1; i += 1) {
    const a = notes[i]
    const b = notes[i + 1]
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x)
      return a.freq * (b.freq / a.freq) ** t
    }
  }
  return last.freq
}

// Positions of the soft clicks that mark each unit on the time axis.
export function tickXs(fromX, toX, step) {
  if (!(step > 0)) return []
  const ticks = []
  const first = Math.ceil(fromX / step - 1e-9) * step
  for (let x = first; x <= toX + 1e-9; x += step) {
    ticks.push(Math.round(x * 1e6) / 1e6 + 0) // + 0 turns -0 into 0
  }
  return ticks
}

// How the value changes between each pair of readings. The AI tutor will
// receive these facts (Phase 4) instead of working out numbers itself.
export function detectSegments(points) {
  const segments = []
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]
    const b = points[i + 1]
    const rate = (b.y - a.y) / (b.x - a.x)
    let kind = 'flat'
    if (rate > 0) kind = 'rising'
    if (rate < 0) kind = 'falling'
    segments.push({ fromX: a.x, toX: b.x, fromY: a.y, toY: b.y, rate, kind })
  }
  return segments
}

// Check a table before anyone hears it. Returns a list of problems
// (an empty list means the table passed).
export function validateTable(table) {
  const problems = []
  const { x_axis: xa, y_axis: ya, points } = table
  if (!xa?.unit) problems.push('The x axis has no unit.')
  if (!ya?.unit) problems.push('The y axis has no unit.')
  if (!(xa?.tick_step > 0)) problems.push('The x axis tick step must be positive.')
  if (!Array.isArray(points) || points.length < 2) {
    problems.push('The table needs at least two readings.')
    return problems
  }
  points.forEach((p, i) => {
    if (i > 0 && p.x <= points[i - 1].x) {
      problems.push(`Reading ${i + 1}: x must be larger than the reading before it.`)
    }
    if (xa && (p.x < xa.min || p.x > xa.max)) {
      problems.push(`Reading ${i + 1}: x = ${p.x} is outside the x axis (${xa.min} to ${xa.max}).`)
    }
    if (ya && (p.y < ya.min || p.y > ya.max)) {
      problems.push(`Reading ${i + 1}: y = ${p.y} is outside the y axis (${ya.min} to ${ya.max}).`)
    }
  })
  return problems
}
