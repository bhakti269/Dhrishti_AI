// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../App.jsx'
import { api } from '../lib/api.js'

it('waits for consent, wakes, changes view, drafts without sending and stops', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  let current
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    abort() { current = null }
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  const tutor = vi.spyOn(api, 'tutorTurn')
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const find = selector => document.querySelector(selector)
  const say = async phrase => {
    const result = Object.assign([{transcript:phrase}], {isFinal:true})
    await act(async () => {
      current.onresult({results:[result]})
      current.onend()
      await vi.advanceTimersByTimeAsync(400)
    })
  }
  try {
    await act(async () => root.render(<App lang="en" studentChange={{current:null}} />))
    expect(current).toBeUndefined()
    await act(async () => find('.hands .primary').click())
    await say('table mode')
    expect(find('.readings')).toBeNull()
    await say('Hey Drishti, table mode')
    expect(find('.readings')).toBeTruthy()
    expect(find('#assistant').hidden).toBe(false)
    await say('Answer four minutes')
    expect(find('#answer').value).toBe('four minutes')
    expect(tutor).not.toHaveBeenCalled()
    await say('close assistant')
    expect(find('#assistant').hidden).toBe(true)
    await say('Hi Dristi')
    expect(find('#assistant').hidden).toBe(false)
    await say('stop listening')
    expect(find('.mic-off')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
