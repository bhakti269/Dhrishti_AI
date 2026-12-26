import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import RuntimeStatus from './RuntimeStatus.jsx'
import { TEACHER } from '../lib/teacherWords.js'

describe('runtime disclosure', () => {
  it.each(['en', 'hi', 'kn'])('labels the isolated rehearsal in %s', (lang) => {
    const markup = renderToStaticMarkup(<RuntimeStatus lang={lang} health={{ judge_mode: true, extractor: 'mock', tutor: 'offline' }} />)
    expect(markup).toContain('role="status"')
    expect(markup).toContain(TEACHER[lang].judgeStatus)
  })
  it('distinguishes a configured provider from a successful provider call', () => {
    const markup = renderToStaticMarkup(<RuntimeStatus lang="en" health={{ judge_mode: false, extractor: 'gemini', tutor: 'gemini' }} />)
    expect(markup).toContain('Gemini extraction configured')
    expect(markup).toContain('Gemini tutor configured')
    expect(markup).not.toContain('Judge demo')
  })
  it('reports an unavailable backend but not a pending initial request', () => {
    expect(renderToStaticMarkup(<RuntimeStatus lang="en" health={null} />)).toContain(TEACHER.en.runtimeUnavailable)
    expect(renderToStaticMarkup(<RuntimeStatus lang="en" />)).toBe('')
  })
})
