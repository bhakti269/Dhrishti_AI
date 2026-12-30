import { useCallback, useEffect, useRef, useState } from 'react'

// Each step starts after React commits the previous one, so it sees the new
// graph, mode, speed and reading. Identity checks discard late audio callbacks.
export function useVoiceSequence(execute, interrupt, scope) {
  const current = useRef(null)
  const [cursor, setCursor] = useState(null)
  const latest = useRef(null)
  useEffect(() => { latest.current = { execute, interrupt } })

  function start(plan) {
    const first = { plan, index: 0, started: false }
    current.current = first
    setCursor(first)
  }
  const detach = useCallback(() => {
    if (!current.current) return
    current.current = null
    setCursor(null)
  }, [])
  const cancel = useCallback(() => {
    if (!current.current) return
    detach()
    latest.current.interrupt()
  }, [detach])

  useEffect(() => {
    const onInput = event => {
      if (event.target.closest?.('[data-voice-continue], [data-voice-interrupt]') &&
          (event.type === 'click' || ['Enter', ' '].includes(event.key))) return
      if (event.type === 'keydown' && ['Tab', 'Shift'].includes(event.key)) return
      cancel()
    }
    const hide = () => { if (document.hidden) cancel() }
    document.addEventListener('visibilitychange', hide)
    document.addEventListener('click', onInput, true)
    document.addEventListener('keydown', onInput, true)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      document.removeEventListener('click', onInput, true)
      document.removeEventListener('keydown', onInput, true)
      cancel()
    }
  }, [scope, cancel])

  useEffect(() => {
    if (!cursor || current.current !== cursor || cursor.started) return
    cursor.started = true
    const { plan, index } = cursor
    const done = () => {
      if (current.current !== cursor) return
      const next = index + 1 < plan.steps.length ? { plan, index: index + 1, started: false } : null
      current.current = next
      setCursor(next)
    }
    const wait = () => {
      if (index + 1 === plan.steps.length) return done()
      if (current.current !== cursor) return
      const waiting = { ...cursor, resume: () => {
        if (current.current !== waiting) return
        current.current = cursor
        done()
      } }
      current.current = waiting
      setCursor(waiting)
    }
    try {
      latest.current.execute(plan, index, done, wait, cancel)
    } catch {
      cancel()
    }
  }, [cursor, cancel])

  useEffect(() => {
    if (!cursor) return
    const timer = setTimeout(cancel, 120000)
    return () => clearTimeout(timer)
  }, [cursor, cancel])

  return { start, cancel, detach, active: Boolean(cursor), resume: cursor?.resume,
    position: cursor && [cursor.index + 1, cursor.plan.steps.length] }
}
