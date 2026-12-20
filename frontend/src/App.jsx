import { useEffect, useMemo, useRef, useState } from 'react'
import { GRAPHS as SAMPLES } from './data/graphs.js'
import { api } from './lib/api.js'
import { withFrequencies } from './lib/sonify.js'
import { AudioEngine } from './lib/audioEngine.js'
import { hasVoice, onVoicesChanged, speak, stopSpeaking } from './lib/speech.js'
import { UI, describeGraph, describePoint } from './lib/words.js'
import GraphPicture from './components/GraphPicture.jsx'
import './App.css'

// One second per grid step on the time axis (two when slow), so a graph
// from 0 to 60 seconds in steps of 10 plays as fast as one from 0 to 6.
const SECONDS_PER_STEP = { normal: 1, slow: 2 }
const NO_MARK = { start: null, end: null }

export default function App() {
  const [engine] = useState(() => new AudioEngine())
  // Locked graphs from the teacher come first; the built-in samples always work offline.
  const [graphs, setGraphs] = useState(SAMPLES)
  const [samplesOnly, setSamplesOnly] = useState(false)
  const [graphId, setGraphId] = useState(SAMPLES[0].id)
  const [lang, setLang] = useState('en')
  const [slow, setSlow] = useState(false)
  const [index, setIndex] = useState(0)
  const [mark, setMark] = useState(NO_MARK)
  const [playing, setPlaying] = useState(false)
  const [playTo, setPlayTo] = useState(null)
  const [pausedX, setPausedX] = useState(null)
  const [playheadX, setPlayheadX] = useState(null)
  const [message, setMessage] = useState(UI.en.welcome)
  const [appVoice, setAppVoice] = useState(true)
  const [hindiVoice, setHindiVoice] = useState(false)
  const speakTimer = useRef(null)
  const playerRef = useRef(null)

  const graph = graphs.find((g) => g.id === graphId) ?? graphs[0]
  const notes = useMemo(() => withFrequencies(graph.points), [graph])
  const t = UI[lang]
  const last = graph.points.length - 1
  const speedFor = (isSlow) => SECONDS_PER_STEP[isSlow ? 'slow' : 'normal'] / graph.x_axis.tick_step

  // Show a message, and speak it unless the student uses their own screen reader.
  // makeText(lang) returns the text in that language.
  function announce(makeText, forLang = lang) {
    clearTimeout(speakTimer.current) // a newer message replaces a pending one
    setMessage(makeText(forLang))
    if (!appVoice) return
    const speakLang = forLang === 'hi' && !hindiVoice ? 'en' : forLang
    speak(makeText(speakLang), speakLang)
  }
  const announceRef = useRef(announce)
  useEffect(() => {
    announceRef.current = announce
  })

  function startPlayback(fromX, toX, secondsPerUnit) {
    stopSpeaking()
    clearTimeout(speakTimer.current)
    engine.play({
      notes,
      fromX,
      toX,
      secondsPerUnit,
      tickStep: graph.x_axis.tick_step,
      onEnd: () => {
        setPlaying(false)
        setPausedX(null)
        setPlayheadX(null)
        const wholeGraph = toX === graph.points[last].x
        announceRef.current((l) => (wholeGraph ? UI[l].end : UI[l].sectionDone))
      },
    })
    setPlaying(true)
    setPlayTo(toX)
    setMessage(t.playing)
  }

  // The reading at or just before a position.
  function readingAt(x) {
    let i = 0
    graph.points.forEach((p, k) => {
      if (p.x <= x + 1e-9) i = k
    })
    return i
  }

  function togglePlay() {
    if (playing) {
      const x = engine.stop()
      setPlaying(false)
      setPausedX(x)
      setPlayheadX(x)
      if (x !== null) setIndex(readingAt(x))
      announce((l) => UI[l].paused)
      return
    }
    const first = graph.points[0].x
    const end = graph.points[last].x
    let from = pausedX ?? first
    let to = pausedX !== null && playTo !== null ? playTo : end
    if (from >= to - 1e-6) {
      from = first
      to = end
    }
    setPausedX(null)
    startPlayback(from, to, speedFor(slow))
  }

  function step(i) {
    const k = Math.min(Math.max(i, 0), last)
    engine.stop()
    setPlaying(false)
    setPausedX(null)
    setIndex(k)
    setPlayheadX(notes[k].x)
    engine.playTone(notes[k].freq)
    clearTimeout(speakTimer.current)
    speakTimer.current = setTimeout(() => {
      announceRef.current((l) => describePoint(graph.points[k], graph, l))
    }, 400)
  }

  function markStart() {
    setMark((m) => ({ ...m, start: index }))
    announce((l) => `${UI[l].sectionStart}: ${describePoint(graph.points[index], graph, l)}`)
  }

  function markEnd() {
    setMark((m) => ({ ...m, end: index }))
    announce((l) => `${UI[l].sectionEnd}: ${describePoint(graph.points[index], graph, l)}`)
  }

  function replaySection() {
    if (mark.start === null || mark.end === null || mark.end <= mark.start) {
      announce((l) => UI[l].needSection)
      return
    }
    setPausedX(null)
    startPlayback(
      graph.points[mark.start].x,
      graph.points[mark.end].x,
      speedFor(slow),
    )
  }

  function toggleSpeed() {
    const nextSlow = !slow
    setSlow(nextSlow)
    if (playing) {
      // Carry on from the same place at the new speed.
      const x = engine.stop()
      startPlayback(x ?? graph.points[0].x, playTo, speedFor(nextSlow))
      return
    }
    announce((l) => (nextSlow ? UI[l].slow : UI[l].normal))
  }

  function toggleLang() {
    const next = lang === 'en' ? 'hi' : 'en'
    setLang(next)
    if (next === 'hi' && !hindiVoice) {
      announce((l) => `${UI[l].switchedLang} ${UI[l].noHindiVoice}`, next)
    } else {
      announce((l) => UI[l].switchedLang, next)
    }
  }

  function toggleVoice() {
    const next = !appVoice
    setAppVoice(next)
    if (next) {
      setMessage(t.voiceOnMsg)
      const speakLang = lang === 'hi' && !hindiVoice ? 'en' : lang
      speak(UI[speakLang].voiceOnMsg, speakLang)
    } else {
      stopSpeaking()
      setMessage(t.voiceOffMsg)
    }
  }

  function info() {
    announce((l) => describeGraph(graph, l))
  }

  function changeGraph(id) {
    const g = graphs.find((x) => x.id === id)
    engine.stop()
    clearTimeout(speakTimer.current)
    setGraphId(id)
    setPlaying(false)
    setPausedX(null)
    setPlayheadX(null)
    setPlayTo(null)
    setIndex(0)
    setMark(NO_MARK)
    announce((l) => `${g.title[l]}. ${g.question[l]}`)
  }

  // Keyboard controls. We use the physical key (event.code), so they also
  // work when the keyboard is set to a Hindi layout.
  function onKey(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const tag = e.target.tagName
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return
    if (tag === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return
    const actions = {
      Space: togglePlay,
      ArrowRight: () => step(index + 1),
      ArrowLeft: () => step(index - 1),
      Home: () => step(0),
      End: () => step(last),
      BracketLeft: markStart,
      BracketRight: markEnd,
      KeyI: info,
      KeyR: replaySection,
      KeyS: toggleSpeed,
      KeyL: toggleLang,
      KeyV: toggleVoice,
    }
    // Fallback by typed character, for keyboards that report no key code.
    const byChar = {
      ' ': 'Space',
      '[': 'BracketLeft',
      ']': 'BracketRight',
      i: 'KeyI',
      r: 'KeyR',
      s: 'KeyS',
      l: 'KeyL',
      v: 'KeyV',
    }
    const action = actions[e.code] || actions[byChar[e.key?.toLowerCase()]]
    if (action) {
      e.preventDefault()
      action()
    }
  }
  const onKeyRef = useRef(onKey)
  useEffect(() => {
    onKeyRef.current = onKey
  })

  useEffect(() => {
    const handler = (e) => onKeyRef.current(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // Move the playhead on screen while sound plays.
  useEffect(() => {
    if (!playing) return undefined
    let id
    const tick = () => {
      const x = engine.currentX()
      if (x !== null) setPlayheadX(x)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, engine])

  // Load the graphs the teacher has locked. Without the backend, the samples still work.
  useEffect(() => {
    let live = true
    api.lessons().then(
      (lessons) => live && setGraphs([...lessons, ...SAMPLES]),
      () => live && setSamplesOnly(true),
    )
    return () => {
      live = false
    }
  }, [])

  // Find out whether this device has a Hindi voice (voices load late).
  useEffect(() => {
    const update = () => setHindiVoice(hasVoice('hi'))
    update()
    return onVoicesChanged(update)
  }, [])

  useEffect(() => {
    playerRef.current?.focus()
    return () => engine.stop()
  }, [engine])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <div className="app">
      <header>
        <h1>Drishti AI</h1>
        <p className="tagline">{t.tagline}</p>
      </header>

      <main>
        <div className="row">
          <label className="field">
            <span>{t.graph}</span>
            <select value={graphId} onChange={(e) => changeGraph(e.target.value)}>
              {graphs.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title[lang]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {samplesOnly && <p className="note">{t.samplesOnly}</p>}

        <section className="question" aria-label={t.question}>
          <h2>{t.question}</h2>
          <p>{graph.question[lang]}</p>
        </section>

        <div
          ref={playerRef}
          className="player"
          role="application"
          tabIndex={0}
          aria-label={t.playerLabel}
        >
          <GraphPicture
            graph={graph}
            lang={lang}
            label={t.graphPicture}
            index={index}
            playheadX={playheadX}
            mark={mark}
          />
          <p className="status" aria-live={appVoice ? 'off' : 'polite'}>
            {message}
          </p>
        </div>

        <div className="controls" role="toolbar" aria-label={t.keysTitle}>
          <button onClick={info}>{t.info} <kbd>I</kbd></button>
          <button className="primary" onClick={togglePlay}>
            {playing ? t.pause : t.play} <kbd>Space</kbd>
          </button>
          <button onClick={() => step(index - 1)}>{t.prev} <kbd>←</kbd></button>
          <button onClick={() => step(index + 1)}>{t.next} <kbd>→</kbd></button>
          <button onClick={markStart}>{t.markStart} <kbd>[</kbd></button>
          <button onClick={markEnd}>{t.markEnd} <kbd>]</kbd></button>
          <button onClick={replaySection}>{t.replay} <kbd>R</kbd></button>
          <button onClick={toggleSpeed} aria-pressed={slow}>
            {slow ? t.speedSlow : t.speedNormal} <kbd>S</kbd>
          </button>
          <button onClick={toggleLang}>{t.language} <kbd>L</kbd></button>
          <button onClick={toggleVoice} aria-pressed={!appVoice}>
            {appVoice ? t.voiceOn : t.voiceOff} <kbd>V</kbd>
          </button>
        </div>

        <section className="help">
          <h2>{t.keysTitle}</h2>
          <dl>
            {t.keys.map(([key, what]) => (
              <div key={key}>
                <dt><kbd>{key}</kbd></dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  )
}
