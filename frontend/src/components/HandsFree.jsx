import { useEffect, useRef, useState } from 'react'
import { ALL_COMMANDS, command, HELP } from '../lib/commands.js'
import { canListen, listen, installSpeech } from '../lib/listen.js'
import { isSpeaking } from '../lib/speech.js'
import { UI } from '../lib/words.js'
import { VOICE } from '../lib/voiceWords.js'

export default function HandsFree({ lang, mode, paused, run, mic, cloud, setCloud, hands, say }) {
  const v = VOICE[lang]
  const [enabled, enable] = useState(false)
  const [message, setMessage] = useState('')
  const [awake, setAwake] = useState(false)
  const latest = useRef(run)
  const until = useRef(0)
  const details = useRef(null)
  const heardPolicy = useRef(null) // where the sound goes, once the student has been told
  const policy = (l) => VOICE[l][mode === 'local' ? 'policyLocal' : cloud ? 'policyCloud' : 'policyBrowser']
  useEffect(() => { latest.current = run })
  const speakError = useRef(null)
  useEffect(() => { speakError.current = (key) => say?.((l) => UI[l][key]) })

  function start() {
    details.current.open = false
    until.current = 0
    setMessage('')
    enable(true)
  }
  // The F key. The first press only says where the sound goes; the second agrees to it.
  useEffect(() => {
    if (!hands) return undefined
    hands.current = () => {
      if (enabled) {
        enable(false)
        say((l) => VOICE[l].handsOff)
      } else if (paused || !canListen(mode)) {
        say((l) => (paused ? VOICE[l].handsUnavailable : UI[l].noListen))
      } else if (heardPolicy.current !== policy('en')) {
        heardPolicy.current = policy('en')
        say((l) => `${policy(l)} ${VOICE[l].askEnable}`)
      } else {
        start()
        // Pressing F is as clear as saying the name, so the first commands need no name.
        until.current = Date.now() + 45000 // the spoken message uses about 10 s of this
        say((l) => VOICE[l].handsOn)
      }
    }
    return () => { hands.current = null }
  })
  useEffect(() => {
    if (!enabled || paused) return
    let disposed = false, timer, stop
    function hear() {
      if (disposed || document.hidden || isSpeaking() || stop) return
      let text = ''
      setAwake(Date.now() < until.current)
      stop = listen(lang, { commands: true, mode, onText: value => { text = value }, onEnd: error => {
        if (disposed || !stop) return
        stop = null
        if (error && error !== 'noSpeech') {
          enable(false)
          setMessage(UI[lang][error])
          speakError.current(error)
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
      else hear()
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
  return <div className="hands" lang={lang}>
    <details ref={details}>
      <summary>{v.title}{mode === 'local' && ` · ${v.localSpeech}`}</summary>
      <p id="mic-policy">{policy(lang)} {v.howTo}</p>
      {setCloud && <label className="choice"><input type="checkbox" disabled={enabled || paused} checked={cloud} onChange={e => setCloud(e.target.checked)} />{v.useGemini}</label>}
      {!enabled && <button className="primary" aria-describedby="mic-policy" disabled={paused || !canListen(mode)} onClick={start}>{v.enable}</button>}
      {!mode && window.SpeechRecognition?.install && !enabled && <button onClick={async () => setMessage(await installSpeech(lang) ? v.installReady : v.installNone)}>{v.install}</button>}
      {!canListen(mode) && <p>{UI[lang].noListen}</p>}
      <p>{HELP[lang]} {lang === 'en' && ALL_COMMANDS}</p>
    </details>
    {enabled && <button className="mic-off" onClick={() => enable(false)}>{v.stop}</button>}
    <span role="status">{enabled ? paused ? v.paused : awake ? v.awake : v.waiting : message}</span>
  </div>
}
