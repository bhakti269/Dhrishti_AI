import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import PracticeGuide from './PracticeGuide.jsx'
import { newPractice, recordPracticeAction } from '../lib/practice.js'

function render(props = {}) {
  return renderToStaticMarkup(
    <PracticeGuide lang="en" seen={false} appVoice={true} session={null} {...props} />,
  )
}

describe('guided practice accessible interface', () => {
  it('offers a skippable first-run invitation and an always-available replay', () => {
    expect(render()).toContain('Start guided practice')
    expect(render()).toContain('Skip for now')
    expect(render({ seen: true })).toContain('Practice the controls')
  })
  it('shows current instructions, step progress, and a disabled Continue until an action is tried', () => {
    const before = render({ session: newPractice() })
    const after = render({ session: recordPracticeAction(newPractice(), 'info') })
    expect(before).toContain('Step 1 of 4')
    expect(before).toContain('role="status"')
    expect(before).toMatch(/<button[^>]*disabled[^>]*>Continue<\/button>/)
    expect(after).not.toMatch(/<button[^>]*disabled[^>]*>Continue<\/button>/)
    expect(after).toContain('You tried this control')
  })
  it('supports the spoken-table alternative and respects app voice preference', () => {
    const markup = render({ session: { step: 1, tried: false }, inTable: true, appVoice: false })
    expect(markup).toContain('Read the table')
    expect(markup).not.toContain('Read instructions aloud')
    expect(markup).toContain('App voice: off')
  })
  it('shows the final choice and a keyboard escape route, without a pilot answer form', () => {
    const markup = render({ session: { step: 3, tried: false } })
    expect(markup).toContain('Choose a lesson')
    expect(markup).toContain('Exit practice')
    expect(markup).toContain('Go to graph player')
    expect(markup).not.toContain('<form')
  })
})
