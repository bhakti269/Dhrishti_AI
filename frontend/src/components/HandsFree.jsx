import { useEffect, useRef, useState } from 'react'
import { command, help } from '../lib/commands.js'
import { canListen, listen, installSpeech } from '../lib/listen.js'
import { isSpeaking } from '../lib/speech.js'
import { UI } from '../lib/words.js'

export default function HandsFree({ lang, mode, paused, run, mic, cloud, setCloud }) {
  const [enabled, enable] = useState(false)
  const [message, setMessage] = useState('')
  const [awake, setAwake] = useState(false)
  const latest = useRef(run)
  const until = useRef(0)
  const details = useRef(null)
  useEffect(() => { latest.current = run })
  useEffect(() => {
    if (!enabled || paused) return
    let disposed = false, timer, stop
    function start() {
      if (disposed || document.hidden || isSpeaking() || stop) return
      let text = ''
      setAwake(Date.now() < until.current)
      stop = listen(lang, { commands: true, mode, onText: value => { text = value }, onEnd: error => {
        if (disposed || !stop) return
        stop = null
        if (error && error !== 'noSpeech') {
          enable(false)
          setMessage(UI[lang][error])
          details.current.open = true
          return
        }
        if (!text || document.hidden || isSpeaking()) return
        const parsed = command(text, Date.now() < until.current)
        if (!parsed) return
        const off = parsed.action === 'stop listening'
        until.current = off || parsed.action === 'close assistant' ? 0 : Date.now() + 30000
        setAwake(Boolean(until.current))
        if (off) { enable(false); return }
        latest.current(parsed)
      } })
      mic.current = cancel
    }
    function cancel() { stop?.cancel(); stop = null }
    function tick() {
      if (document.hidden || isSpeaking()) cancel()
      else start()
    }
    timer = setInterval(tick, 350)
    document.addEventListener('visibilitychange', tick)
    tick()
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      cancel()
      mic.current = null
    }
  }, [enabled, paused, lang, mode, mic])
  return <div className="hands" lang="en">
    <details ref={details}>
      <summary>Voice controls{mode === 'local' && ' · Local speech'}</summary>
      <p id="mic-policy">{mode === 'local' ? 'Short audio clips go to the Drishti server for local transcription.' : cloud ? 'Short clips go through the Drishti server to Gemini.' : 'Your browser may send ambient audio to its speech service.'} Hands-free listens while this tab is visible. Say “Hey Drishti” or “Hi Dristi”, then a command. After 30 seconds of inactivity, say the name again.</p>
      {setCloud && <label className="choice"><input type="checkbox" disabled={enabled || paused} checked={cloud} onChange={e => setCloud(e.target.checked)} />Use Gemini for voice input</label>}
      {!enabled && <button className="primary" aria-describedby="mic-policy" disabled={paused || !canListen(mode)} onClick={() => { details.current.open = false; until.current = 0; setMessage(''); enable(true) }}>Enable hands-free</button>}
      {!mode && window.SpeechRecognition?.install && !enabled && <button onClick={async () => setMessage(await installSpeech(lang) ? 'On-device speech ready. Try again.' : 'No local speech pack available for this language.')}>Install offline speech</button>}
      {!canListen(mode) && <p>{UI[lang].noListen}</p>}
      <p>{help}</p>
    </details>
    {enabled && <button className="mic-off" onClick={() => enable(false)}>Stop listening</button>}
    <span role="status">{enabled ? paused ? 'Commands paused' : awake ? 'Listening for commands' : 'Listening for “Hey Drishti”' : message}</span>
  </div>
}
