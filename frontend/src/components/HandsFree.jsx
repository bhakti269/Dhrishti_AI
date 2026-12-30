import { useCallback, useEffect, useRef, useState } from 'react'
import { isExplanation, mayContinue, routeConversation, suggestedRoute } from '../lib/conversation.js'
import { api } from '../lib/api.js'
import { ALL_COMMANDS, chatAction, command, HELP, withoutWake } from '../lib/commands.js'
import { canListen, listen, installSpeech } from '../lib/listen.js'
import { interruption } from '../lib/interruption.js'
import { isSpeaking, narrationText, stopSpeaking } from '../lib/speech.js'
import { UI } from '../lib/words.js'
import { VOICE } from '../lib/voiceWords.js'

// How long commands need no name, counted from the last command or the app's last sound.
const AWAKE = 60000

export default function HandsFree({ lang, mode, paused, playing, run, mic, cloud, setCloud, naturalAvailable, natural, setNatural, scope, recent, sequence, hands, say, resume, onResumed }) {
  const v = VOICE[lang]
  const [enabled, enable] = useState(Boolean(resume)) // still on after a live chat it started
  const [message, setMessage] = useState('')
  const [awake, setAwake] = useState(false)
  const [resolving, setResolving] = useState(false)
  const allowIntent = naturalAvailable && natural
  const latest = useRef(run)
  const until = useRef(0)
  const flow = useRef(sequence)
  useEffect(() => { flow.current = sequence })
  const running = sequence.active
  useEffect(() => {
    if (!resume) return
    until.current = Date.now() + AWAKE
    onResumed()
  }, [resume, onResumed])
  const wasRunning = useRef(false)
  useEffect(() => {
    if (wasRunning.current && enabled && !document.hidden) until.current = Date.now() + AWAKE
    wasRunning.current = running
  }, [running, enabled])
  const disable = useCallback(() => {
    flow.current.cancel()
    recent.current = null
    until.current = 0
    enable(false)
  }, [recent])
  const warned = useRef(false)
  const rested = useRef(false) // the student has been told how to wake it
  const [heard, setHeard] = useState('')
  const details = useRef(null)
  const heardPolicy = useRef(null) // where the sound goes, once the student has been told
  const policy = (l) => VOICE[l][mode === 'local' ? 'policyLocal' : cloud ? 'policyCloud' : 'policyBrowser']
  const graphPlaying = useRef(playing)
  useEffect(() => { latest.current = run; graphPlaying.current = playing })
  const speakError = useRef(null)
  const speakRest = useRef(null)
  useEffect(() => {
    speakError.current = (key) => say?.((l) => UI[l][key])
    speakRest.current = () => say?.((l) => VOICE[l].resting)
  })

  function start() {
    details.current.open = false
    until.current = 0
    warned.current = false
    rested.current = false
    setHeard('')
    setMessage('')
    enable(true)
  }
  // The F key. The first press only says where the sound goes; the second agrees to it.
  useEffect(() => {
    if (!hands) return undefined
    hands.current = () => {
      if (enabled) {
        disable()
        say((l) => VOICE[l].handsOff)
      } else if (paused || !canListen(mode)) {
        say((l) => (paused ? VOICE[l].handsUnavailable : UI[l].noListen))
      } else if (heardPolicy.current !== policy('en')) {
        heardPolicy.current = policy('en')
        say((l) => `${policy(l)} ${VOICE[l].askEnable}`)
      } else {
        start()
        // Pressing F is as clear as saying the name, so the first commands need no name.
        until.current = Date.now() + AWAKE
        say((l) => VOICE[l].handsOn)
      }
    }
    return () => { hands.current = null }
  })
  useEffect(() => {
    if (!enabled || paused) return
    let disposed = false, timer, stop, pending
    function cancelIntent() {
      if (!pending) return
      pending.abort()
      pending = null
      setResolving(false)
    }
    // Background speech must never keep a session awake or start a spoken error loop.
    function noticeOnce(notice) {
      if (warned.current) return
      warned.current = true
      latest.current({ notice })
    }
    function dispatch(parsed) {
      const fallback = allowIntent && !parsed.inferred ? text => resolve(text, parsed.wake) : null
      const handled = latest.current(parsed, fallback)
      if (handled === 'needContext') {
        if (!parsed.inferred || parsed.wake) noticeOnce('needContext')
      } else if (handled === false) {
        if (parsed.wake) noticeOnce('clarify')
      } else if (!pending && parsed.action !== 'close assistant') {
        until.current = Date.now() + AWAKE
      }
    }
    function resolve(text, explicitWake) {
      if (text.length > 240) return false
      classify(text, explicitWake)
    }
    async function classify(text, explicitWake) {
      const request = new AbortController()
      pending = request
      setResolving(true)
      const deadline = setTimeout(() => request.abort(), 11000)
      let result
      try {
        result = await api.voiceIntent(text, lang, request.signal)
      } catch {
        // The student can still use local commands if Gemini is unreachable.
      } finally {
        clearTimeout(deadline)
      }
      if (disposed || pending !== request) return
      pending = null
      setResolving(false)
      if (document.hidden || Date.now() >= until.current) return
      if (!result || request.signal.aborted) return noticeOnce('unavailable')
      const route = suggestedRoute(result)
      if (route?.notice) return noticeOnce(route.notice)
      if (route) dispatch({ ...route, inferred: true, wake: explicitWake })
      else if (explicitWake) noticeOnce('clarify')
    }
    let restricted = false
    function start() {
      if (disposed || document.hidden || stop) return
      const spoken = restricted ? narrationText() : ''
      let text = ''
      setAwake(running || Date.now() < until.current)
      stop = listen(lang, { commands: !restricted, interrupting: restricted, controlsOnly: running || restricted, mode,
        more: value => !running && !restricted && (Date.now() < until.current || withoutWake(value) !== value.trim()) && mayContinue(value),
         onText: value => { text = value }, onEnd: error => {
        if (disposed || !stop) return
        stop = null
        if (error && error !== 'noSpeech') {
          cancelIntent()
          disable()
          setMessage(UI[lang][error])
          speakError.current(error)
          details.current.open = true
          return
        }
        if (!text || document.hidden || running !== flow.current.active) return
        if (restricted || isSpeaking()) {
          const signal = interruption(text, spoken || narrationText(), true)
          if (!signal) return
          cancelIntent()
          stopSpeaking()
          if (running) flow.current.cancel()
          else if (graphPlaying.current) dispatch({action:'pause'})
          if (signal === 'end') return disable()
          until.current = Date.now() + AWAKE
          return
        }
        if (running) {
          // During a sequence never classify our own narration as a new request.
          const { action } = command(text, true)
          if (action === 'stop listening') return disable()
          if (chatAction(text) === 'pause' || ['stop', 'pause', 'cancel', 'cancel sequence', 'stop sequence', 'cancel that',
               'रद्द करो', 'ರದ್ದು ಮಾಡಿ'].includes(action)) flow.current.cancel()
          else if (['continue', 'next', 'जारी रखो', 'ಮುಂದುವರಿಸಿ'].includes(action)) flow.current.resume?.()
          else return
          until.current = Date.now() + AWAKE
          return
        }
        const parsed = graphPlaying.current && chatAction(text) === 'pause'
          ? { action: 'pause' }
          : command(text, Date.now() < until.current)
        if (!parsed) return
        setHeard(text)
        const addressed = parsed.wake || Date.now() < until.current
        cancelIntent()
        const off = parsed.action === 'stop listening'
        if (parsed.wake && Date.now() >= until.current) {
          warned.current = false
          until.current = Date.now() + AWAKE
        }
        if (off || parsed.action === 'close assistant') until.current = 0
        setAwake(Boolean(until.current))
        if (off) { disable(); return }
        const route = routeConversation(text, parsed)
        if (route?.question || route?.action === 'another reading') {
          // A follow-up question needs no name while the student is still in conversation.
          // An answer is written down and read back first, and never sent by itself.
          if (addressed) dispatch(isExplanation(text) ? { action: 'draft', value: withoutWake(text), wake: parsed.wake } : { ...parsed, question: withoutWake(text) })
          return
        }
        if (route && route.action !== 'end') dispatch({ ...route, wake: parsed.wake })
        else dispatch(parsed)
      } })
      mic.current = cancel
    }
    function cancel() { stop?.cancel(); stop = null }
    function tick() {
      if (document.hidden) {
        cancelIntent()
        until.current = 0
        setAwake(false)
      }
      const speaking = isSpeaking()
      if (until.current && !document.hidden) {
        // Listening to a long answer or to the graph must not use up the student's time.
        if (Date.now() < until.current) {
          if (speaking || graphPlaying.current) until.current = Date.now() + AWAKE
        } else if (!speaking && !running) {
          until.current = 0
          setAwake(false)
          // Going back to sleep in silence looks like a fault. Say it once.
          if (!rested.current) speakRest.current()
          rested.current = true
        }
      }
      if (document.hidden || restricted !== speaking) cancel()
      restricted = speaking
      if (!document.hidden) start()
    }
    timer = setInterval(tick, 350)
    document.addEventListener('visibilitychange', tick)
    document.addEventListener('click', cancelIntent)
    document.addEventListener('keydown', cancelIntent)
    tick()
    return () => {
      document.removeEventListener('click', cancelIntent)
      document.removeEventListener('keydown', cancelIntent)
      cancelIntent()
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      cancel()
      mic.current = null
    }
  }, [enabled, paused, lang, mode, mic, allowIntent, scope, disable, running])
  return <div className="hands" lang={lang}>
    <details ref={details}>
      <summary>{v.title}{mode === 'local' && ` · ${v.localSpeech}`}</summary>
      <p id="mic-policy">{policy(lang)} {v.howTo}</p>
      {setCloud && <label className="choice"><input type="checkbox" disabled={enabled || paused} checked={cloud} onChange={e => setCloud(e.target.checked)} />{v.useGemini}</label>}
      {naturalAvailable && <label className="choice">
        <input type="checkbox" disabled={enabled || paused} checked={natural} onChange={e => setNatural(e.target.checked)} />
        {v.natural}
      </label>}
      <p>{v.example}</p>
      {!enabled && <button className="primary" aria-describedby="mic-policy" disabled={paused || !canListen(mode)} onClick={start}>{v.enable}</button>}
      {!mode && window.SpeechRecognition?.install && !enabled && <button onClick={async () => setMessage(await installSpeech(lang) ? v.installReady : v.installNone)}>{v.install}</button>}
      {!canListen(mode) && <p>{UI[lang].noListen}</p>}
      <p>{HELP[lang]} {lang === 'en' && ALL_COMMANDS}</p>
    </details>
    {enabled && <button className="mic-off" onClick={disable}>{v.stop}</button>}
    {running && <button onClick={sequence.cancel}>{v.cancelSequence}</button>}
    {sequence.resume && <button data-voice-continue="true" onClick={sequence.resume}>{v.continueSequence}</button>}
    <span role="status">{running ? `${v.sequence} ${sequence.position.join(' / ')} ${sequence.resume ? v.continueSequence : ''}` : enabled ? paused ? v.paused : resolving ? v.resolving : awake ? v.awake : v.waiting : message}</span>
    {enabled && heard && <span className="hint-text"> {v.heard} “{heard}”</span>}
  </div>
}
