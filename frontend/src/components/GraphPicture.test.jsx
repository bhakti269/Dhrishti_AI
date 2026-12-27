// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { GRAPHS } from '../data/graphs.js'
import { unitName, unitWord } from '../lib/words.js'
import GraphPicture from './GraphPicture.jsx'

it.each([
  ['en', 'Time (minutes)', 'Distance (km)'],
  ['hi', 'समय (मिनट)', 'दूरी (किलोमीटर)'],
  ['kn', 'ಸಮಯ (ನಿಮಿಷ)', 'ದೂರ (ಕಿಲೋಮೀಟರ್)'],
])('names the axes and their units in %s', (lang, across, up) => {
  const box = document.createElement('div')
  box.innerHTML = renderToStaticMarkup(
    <GraphPicture graph={GRAPHS[0]} lang={lang} label="Graph" index={0} playheadX={null} mark={{ start: null, end: null }} />,
  )
  expect([...box.querySelectorAll('.axis-title')].map((e) => e.textContent)).toEqual([across, up])
})

it('knows short units, and leaves unknown ones alone', () => {
  expect([unitName('min', 'kn'), unitName('s', 'hi'), unitName('Km', 'hi')]).toEqual(['ನಿಮಿಷ', 'सेकंड', 'किलोमीटर'])
  expect([unitWord('min', 1, 'en'), unitName('°C', 'kn'), unitName('', 'hi')]).toEqual(['minute', '°C', ''])
})
