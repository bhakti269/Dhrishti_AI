import { useEffect, useRef, useState } from 'react'
import { listen } from './listen.js'
import { isSpeaking } from './speech.js'

// One microphone owner. Wait for tutor audio (including synthesis) to finish
// before starting the next turn so the app cannot answer its own voice.
export function useLiveChat({ enabled, lang, mode, busy, onTurn, onError }) {
  const latest = useRef({})
  useEffect(() => { latest.current = { onTurn, onError } })
  const [partial, setPartial] = useState('')
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!enabled || busy) return
    let disposed = false, mic, readyAt = 0
    function tick() {
      if (disposed || document.hidden) return
      if (isSpeaking()) {
        mic?.cancel()
        mic = null
        setPartial('')
        setStatus('speaking')
        readyAt = Date.now() + 250
        return
      }
      if (mic || Date.now() < readyAt) return
      let final = ''
      setStatus('listening')
      const session = listen(lang, {
        mode, live: true,
        onStatus: setStatus,
        onText(text, complete = true) {
          if (disposed || session !== mic) return
          setPartial(text)
          final = complete ? text.trim() : ''
        },
        onEnd(error) {
          if (disposed || session !== mic) return
          mic = null
          readyAt = Date.now() + 250
          setPartial('')
          if (document.hidden || isSpeaking() || error === 'noSpeech') return
          if (error) return latest.current.onError(error)
          if (final) latest.current.onTurn(final)
        },
      })
      mic = session
    }
    tick()
    const timer = setInterval(tick, 120)
    return () => {
      disposed = true
      clearInterval(timer)
      mic?.cancel()
      setPartial('')
      setStatus('')
    }
  }, [enabled, lang, mode, busy])
  return { partial, status }
}
