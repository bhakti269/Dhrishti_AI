import { useEffect, useRef, useState } from 'react'
import { listen } from './listen.js'
import { isSpeaking, narrationText } from './speech.js'
import { interruption } from './interruption.js'
import { mayContinue } from './conversation.js'

// A session that heard any narration must never submit text as a tutor turn.
// Keep one microphone and switch to a restricted listener while audio plays.
export function useLiveChat({ enabled, lang, mode, busy, playing, onTurn, onInterrupt, onError }) {
  const latest = useRef({})
  useEffect(() => { latest.current = { onTurn, onInterrupt, onError, playing } })
  const [partial, setPartial] = useState('')
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!enabled) return
    let disposed = false, mic, readyAt = 0, restricted = false
    function tick() {
      if (disposed || document.hidden) return
      const speaking = isSpeaking()
      if (restricted !== (speaking || busy)) {
        restricted = speaking || busy
        mic?.cancel()
        mic = null
        setPartial('')
        readyAt = restricted ? 0 : Date.now() + 220
      }
      if (mic || Date.now() < readyAt) return
      let final = '', consumed = false
      const controls = restricted
      const spoken = speaking ? narrationText() : ''
      setStatus(speaking ? 'speaking' : 'listening')
      const session = listen(lang, {
        mode, live: true, interrupting: controls, more: controls ? undefined : mayContinue,
        onStatus: state => { if (!controls && !disposed && session === mic) setStatus(state) },
        onText(text, complete = true) {
          if (disposed || session !== mic || consumed || document.hidden) return
          if (controls || isSpeaking() || latest.current.playing) {
            const signal = interruption(text, spoken || (isSpeaking() ? narrationText() : ''), complete)
            if (signal) {
              consumed = true
              setPartial('')
              latest.current.onInterrupt(signal, text)
              if (mode && !complete) {
                // A local preview already identified the control. No second
                // transcription of this clip is needed.
                session.cancel()
                mic = null
                readyAt = Date.now() + 180
              } else session()
              return
            }
            if (controls || isSpeaking()) return
          }
          setPartial(text)
          final = complete ? text.trim() : ''
        },
        onEnd(error) {
          if (disposed || session !== mic) return
          mic = null
          readyAt = Date.now() + (controls ? 80 : 180)
          setPartial('')
          if (document.hidden || consumed || error === 'noSpeech') return
          if (error) return latest.current.onError(error)
          if (!controls && !isSpeaking() && final) latest.current.onTurn(final)
        },
      })
      mic = session
    }
    tick()
    const timer = setInterval(tick, 80)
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
