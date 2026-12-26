// Tick marks for the graph picture.
// Every tick keeps its grid line, but when the numbers would not fit side by
// side (for example 19 years from 1974 to 1992) only every k-th one is written.

export function ticks(min, max, step) {
  const out = []
  if (![min, max, step].every(Number.isFinite) || step <= 0 || min + step <= min) return out
  for (let i = 0; i <= 200; i += 1) {
    const v = min + i * step
    if (v > max + 1e-9) break
    out.push(Math.round(v * 1e6) / 1e6)
  }
  return out
}

const CHAR_WIDTH = 12 // a digit at the 20px tick font is about 12px wide
const GAP = 12 // space kept between two labels

// How often to write a label: 1 = every tick, 3 = every third tick, ...
export function labelEvery(values, plotWidth) {
  if (values.length < 2) return 1
  const space = plotWidth / (values.length - 1)
  const widest = Math.max(...values.map((v) => String(v).length)) * CHAR_WIDTH + GAP
  return Math.max(1, Math.ceil(widest / space))
}
