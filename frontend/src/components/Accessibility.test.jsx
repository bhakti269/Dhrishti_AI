import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GRAPHS } from '../data/graphs.js'
import ReadingsTable from './ReadingsTable.jsx'
import GraphPicture from './GraphPicture.jsx'

describe('accessible graph alternatives', () => {
  it.each(['en', 'hi', 'kn'])('has a named table, column headers and current reading in %s', (lang) => {
    const graph = GRAPHS[0]
    const markup = renderToStaticMarkup(<ReadingsTable graph={graph} lang={lang} index={1} />)
    expect(markup).toContain(`<caption>${graph.title[lang]}</caption>`)
    expect(markup.match(/scope="col"/g)).toHaveLength(3)
    expect(markup).toContain('aria-current="true"')
    expect(markup).toContain(graph.x_axis.label[lang])
    expect(markup).toContain(graph.y_axis.label[lang])
  })
  it('names the visual graph and keeps its alternative separate', () => {
    const markup = renderToStaticMarkup(<GraphPicture graph={GRAPHS[0]} lang="en" label="Graph picture" index={0}
      playheadX={null} mark={{ start: null, end: null }} />)
    expect(markup).toContain('role="img" aria-label="Graph picture"')
  })
})

function luminance(hex) {
  const rgb = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722
}
function contrast(a, b) {
  return (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
}
describe('representative palette contrast (not a full-page audit)', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
  const palettes = [...css.matchAll(/:root\s*\{([^}]+)\}/g)].map(([, block]) =>
    Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-fA-F]{6});/g)].map(([, key, value]) => [key, value])))
  it.each(palettes.map((p, i) => [i === 0 ? 'light' : 'dark', p]))('has readable %s theme text and focus', (_, p) => {
    for (const [a, b] of [['text', 'bg'], ['text', 'surface'], ['muted', 'surface'], ['on-brand', 'brand']]) {
      expect(contrast(p[a], p[b])).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(p.accent, p.surface)).toBeGreaterThanOrEqual(3)
    expect(contrast(p.border, p.surface)).toBeGreaterThanOrEqual(3)
  })
})
