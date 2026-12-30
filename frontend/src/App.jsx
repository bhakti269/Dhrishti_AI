import { companionPrompt, companionTurn } from './lib/companion.js'
import { GUIDE, lessonCommand, lessonKey, lessonPage } from './lib/voiceLesson.js'
import { comparisonReply, recentRows, rememberRow } from './lib/readingMemory.js'
import { mayClassify, routeConversation, suggestedRoute } from './lib/conversation.js'
import { useLiveChat } from './lib/useLiveChat.js'
import HandsFree from './components/HandsFree.jsx'
import { explainReading, followUps, resolveFollowUp, simpleIntro } from './lib/followUp.js'
import { prepareSequence } from './lib/voiceSequence.js'
import { useVoiceSequence } from './lib/useVoiceSequence.js'
import { ALL_COMMANDS, command, HELP, meaning, onlyStop, startsLive, withoutWake } from './lib/commands.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GRAPHS as SAMPLES } from './data/graphs.js'
import { api } from './lib/api.js'
import { TEACHER, teacherMessage } from './lib/teacherWords.js'
import { contrastAvailable, contrastVersion, panAtX, withFrequencies } from './lib/sonify.js'
import { AudioEngine } from './lib/audioEngine.js'
import { hasVoice, retryVoices, setBackendVoices, speak, stopSpeaking } from './lib/speech.js'
import { canListen, listen } from './lib/listen.js'
import { controlName } from './lib/controlName.js'
import { KEY_GROUPS, UI, describeGraph, describeKeys, describePoint, describeTable, nextLanguage } from './lib/words.js'
import { loadPlace, savePlace } from './lib/place.js'
import { restingRobot, robotPose } from './lib/robot.js'
import { VOICE } from './lib/voiceWords.js'
import { EventLog, finalAnswer, formatSeconds, learnerCodeProblem } from './lib/pilot.js'
import AssistantButton from './components/AssistantButton.jsx'
import Icon from './components/Icon.jsx'
import GraphPicture from './components/GraphPicture.jsx'
import ReadingsTable from './components/ReadingsTable.jsx'
import PracticeGuide from './components/PracticeGuide.jsx'
import {
  PRACTICE_GRAPH, PRACTICE_STEPS, PRACTICE_WORDS, newPractice, nextPractice,
  previousPractice, practiceSeen, recordPracticeAction, rememberPractice,
  loadPlayerPreferences, savePlayerPreferences,
} from './lib/practice.js'
import './App.css'

// One second per grid step on the time axis (two when slow), so a graph
// from 0 to 60 seconds in steps of 10 plays as fast as one from 0 to 6.
const SECONDS_PER_STEP = { normal: 1, slow: 2 }
const NO_MARK = { start: null, end: null }
const NEW_TUTOR = { turns: [], level: 0, offerContrast: false, busy: false, error: null }
const CONTROLS = 'a, button, input, select, textarea, summary, label'
const MOTION_IDS = new Set(SAMPLES.map((g) => g.id))

export default function App({ lang, setLang, studentChange, health, voiceMode, canTeach, accountName }) {
  const [engine] = useState(() => new AudioEngine())
  const playbackId = useRef(0)
  const stopGraph = useCallback(() => {
    playbackId.current++
    return engine.stop()
  }, [engine])
  const [initialPreferences] = useState(loadPlayerPreferences)
  // The built-in Motion library always works offline. Teacher graphs are separate.
  const [graphs, setGraphs] = useState(SAMPLES)
  const [samplesOnly, setSamplesOnly] = useState(false)
  const [graphId, setGraphId] = useState(SAMPLES[0].id)
  const [slow, setSlow] = useState(initialPreferences.slow)
  const [index, setIndex] = useState(0)
  const [mark, setMark] = useState(NO_MARK)
  const [playing, setPlaying] = useState(false)
  const [playTo, setPlayTo] = useState(null)
  const [pausedX, setPausedX] = useState(null)
  const [playheadX, setPlayheadX] = useState(null)
  const [announcementId, setAnnouncementId] = useState(0)
  const [message, setMessage] = useState(UI[lang].welcome)
  const [appVoice, setAppVoice] = useState(initialPreferences.appVoice)
  const [contrastOn, setContrastOn] = useState(false)
  const [tutor, setTutor] = useState(NEW_TUTOR)
  const [answer, setAnswer] = useState('')
  const tutorMode = health?.tutor ?? null
  const judgeMode = health?.judge_mode === true
  const [listening, setListening] = useState(false)
  const [place, setPlace] = useState(loadPlace) // the assistant button's side and height
  const movePlace = (next) => {
    savePlace(next)
    setPlace(next)
  }
  const [voiceNote, setVoiceNote] = useState('')
  const speakTimer = useRef(null)
  const playerRef = useRef(null)
  const answerRef = useRef(null)
  const stopListening = useRef(null)
  const tutorRequest = useRef(0) // replies for an older graph are ignored
  const contrastPending = useRef(null) // the steady version waiting for its introduction
  const [tableMode, setTableMode] = useState(initialPreferences.tableMode)
  // A pilot attempt in progress: { id, learner, condition, coaching }. null when none.
  const [pilot, setPilot] = useState(null)
  const [pilotForm, setPilotForm] = useState({ learner: '', condition: 'drishti', coaching: true, source: 'rehearsal', consent: false })
  const [pilotNote, setPilotNote] = useState('')
  const [pilotBusy, setPilotBusy] = useState(false)
  const eventLog = useRef(null)
  const [seenPractice, setSeenPractice] = useState(practiceSeen)
  const [practice, setPractice] = useState(null)
  const practiceIntroRef = useRef(null)
  const practiceHeadingRef = useRef(null)
  const lessonSelectRef = useRef(null)
  const focusAfterPractice = useRef(null)
  const focusAfterPilot = useRef(false)
  const pilotSetupRef = useRef(null)

  const graph = practice ? PRACTICE_GRAPH : graphs.find((g) => g.id === graphId) ?? graphs[0]
  const teacherGraphs = graphs.filter((g) => !MOTION_IDS.has(g.id))
  const notes = useMemo(() => withFrequencies(graph.points), [graph])
  const t = UI[lang]
  const last = graph.points.length - 1
  const speedFor = (isSlow) => SECONDS_PER_STEP[isSlow ? 'slow' : 'normal'] / graph.x_axis.tick_step
  // During a pilot attempt the condition decides; otherwise the student does.
  const inTable = pilot ? pilot.condition === 'table' : tableMode
  const coachingOn = !practice && (!pilot || (pilot.condition === 'drishti' && pilot.coaching))

  // Store only an activity and a cursor, never a transcript or an executable callback.
  const recent = useRef(null)
  function remember(kind, offset = 0) {
    if (document.hidden) return
    const memory = kind === 'lesson' ? null : recent.current?.memory
    recent.current = { kind, offset, expires: Date.now() + 120000, memory }
  }
  function rememberReading(row) {
    remember('reading')
    if (floating && !document.hidden) recent.current.memory = rememberRow(recent.current.memory, graph, row)
  }
  const wakeMic = useRef(null)
  const handsFree = useRef(null) // turns hands-free on or off (see HandsFree.jsx)
  const started = useRef(false) // the student has pressed a key or tapped since the page opened
  const byTab = useRef(false) // the Tab key is moving the focus
  const [panel, setPanel] = useState(false)
  const [useCloud, setCloud] = useState(false)
  const mode = voiceMode === 'local' || (voiceMode === 'cloud' && useCloud) ? voiceMode : null
  const floating = coachingOn && !pilot
  const [natural, setNatural] = useState(false)
  const naturalAvailable = tutorMode === 'gemini' && !judgeMode && !pilot
  const intentRequest = useRef(null)
  const [resolving, setResolving] = useState(false)
  const cancelIntent = useCallback(() => {
    intentRequest.current?.abort()
    intentRequest.current = null
    setResolving(false)
  }, [])
  const onboarding = useRef(null)
  const speechRate = useRef(0.95)
  const [live, setLive] = useState(false)
  const [liveByVoice, setLiveByVoice] = useState(false)
  const [resumeHands, setResumeHands] = useState(false)
  const handsResumed = useCallback(() => setResumeHands(false), [])
  const [dictating, setDictating] = useState(false)
  const [completed, setCompleted] = useState(() => new Set())
  const catalogPage = useRef(0)
  const guide = GUIDE[lang]
  const catalog = [...SAMPLES, ...teacherGraphs]
  const completedCount = catalog.filter(item => completed.has(lessonKey(item))).length
  const liveRequest = useRef(null)
  const v = VOICE[lang]
  const cancelReply = useCallback(() => {
    if (liveRequest.current) {
      liveRequest.current.abort()
      liveRequest.current = null
      tutorRequest.current++
      setTutor(tu => ({ ...tu, busy: false }))
    }
  }, [])
  const cancelInput = useCallback(() => {
    cancelIntent()
    cancelReply()
    onboarding.current = null
    speechRate.current = 0.95
    setLive(false)
    setDictating(false)
    if (stopListening.current) setVoiceNote('') // it said "Listening"
    stopListening.current?.cancel()
    stopListening.current = null
    setListening(false)
  }, [cancelIntent, cancelReply])
  function openTutor(focus = true) {
    if (practice) return
    setPanel(true)
    if (!focus) return
    requestAnimationFrame(() => answerRef.current?.focus())
    sayTutor((l) => (answer ? `${UI[l].draftSays(answer)}. ${UI[l].answerHelp}` : UI[l].answerHelp))
  }
  function closeTutor() {
    recent.current = null
    cancelInput()
    setPanel(false)
    playerRef.current?.focus()
    sayTutor((l) => UI[l].backAtGraph)
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        recent.current = null
        cancelInput()
      }
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [cancelInput])
  useEffect(() => { setCloud(false); setNatural(false); cancelInput() }, [accountName, voiceMode, cancelInput])
  const priorUser = useRef(accountName)
  useEffect(() => {
    if (priorUser.current !== accountName && !pilot) {
      recent.current = null
      tutorRequest.current++
      setTutor(NEW_TUTOR)
      setAnswer('')
      setPanel(false)
      setVoiceNote('')
      stopSpeaking()
    }
    if (priorUser.current !== accountName) setCompleted(new Set())
    priorUser.current = accountName
  }, [accountName, pilot])

  const sequence = useVoiceSequence(executeStep, resetPlayback,
    JSON.stringify([accountName, voiceMode, lang, Boolean(pilot), Boolean(practice)]))

  function logChat(text, role = 'tutor') {
    setTutor(tu => ({ ...tu, error: null, turns: [...tu.turns, { role, text, control: true, question: true }] }))
  }

  function executeStep(plan, position, done, wait, cancel) {
    const { action } = plan.steps[position]
    const selecting = position === 0 && plan.selecting
    if (practice || pilot || pilotBusy || tutor.busy || document.hidden ||
        (!selecting && graphId !== plan.lessonId) || (selecting && answer.trim())) return cancel()

    // Browser speech reports completion. With a screen reader, the student
    // decides when the live region has finished by saying "continue".
    function read(makeText) {
      if (plan.chat) logChat(makeText(lang))
      if (!appVoice) {
        if (!plan.chat) announce(makeText)
        return wait()
      }
      setMessage(makeText(lang))
      sayAloud(makeText, lang, done, 0.95, cancel)
    }

    if (selecting) return changeGraph(plan.lessonId, read, plan.chat)
    switch (action) {
      case 'describe graph': return info(read)
      case 'repeat question':
        remember('question')
        return read(l => graph.question[l] || graph.question.en)
      case 'table mode':
      case 'sound mode':
        if (inTable === (action === 'table mode')) return done()
        return toggleTable(read)
      case 'slow speed':
      case 'normal speed': {
        const desired = action === 'slow speed'
        if (inTable) return cancel()
        if (slow !== desired) {
          setSlow(desired)
          logEvent('speed', desired ? 'slow' : 'normal')
        }
        if (plan.steps[position + 1]?.action === 'play') return done()
        return read(l => desired ? UI[l].slow : UI[l].normal)
      }
      case 'play':
        logEvent('play', inTable ? 'table' : '')
        if (inTable) {
          remember('table')
          return read(l => describeTable(graph, l))
        }
        remember('graph')
        try {
          return startPlayback(graph.points[0].x, graph.points[last].x, speedFor(slow), done)
        } catch {
          stopGraph()
          setPlaying(false)
          setTableMode(true)
          remember('table')
          return read(l => PRACTICE_WORDS[l].audioFallback + ' ' + describeTable(graph, l))
        }
      case 'first':
      case 'last':
      case 'next':
      case 'previous':
        return step(({ first: 0, last, next: index + 1, previous: index - 1 })[action], read)
      case 'hint':
        // Validation only permits a hint at the end. The normal tutor keeps
        // its own cancellation, grounding, and draft-preservation rules.
        done()
        return askHint()
      default: return cancel()
    }
  }

  function voiceCommand({ action, value, wake, inferred, notice, steps, chat, question, typed }, resolve) {
    if (pilotBusy || pilot?.source === 'participant') return
    if (question) {
      if (!floating || practice || tutor.busy || listening) return false
      openTutor(false)
      return dispatchChat(question, true, routeConversation(question))
    }
    if (action && (action === 'start voice lesson' || startsLive(action)) && !inferred && floating && !practice) return startLive(true, true)
    const draft = typed ? '' : answer
    const slower = action === 'slower please'
    const read = makeText => {
      if (chat) {
        logChat(makeText(lang))
        if (!appVoice) return
      }
      announce(makeText, lang, slower ? 0.72 : 0.95)
    }
    const say = text => read(() => text)
    const tell = key => read(l => VOICE[l][key])
    if (notice) return tell(notice)
    if (action === 'guided exploration') {
      const actions = inTable ? ['describe graph', 'play', 'hint'] : ['describe graph', 'slow speed', 'play', 'hint']
      steps = actions.map(action => ({ action, lesson: 0 }))
    }
    if (steps) {
      if (practice || pilot || tutor.busy || listening) return false
      const plan = prepareSequence(steps, { lessons: [...SAMPLES, ...teacherGraphs], graphId, inTable, answer: draft })
      if (plan.error) return tell(plan.error)
      if (wake && floating) openTutor(false)
      resetPlayback()
      sequence.start({ ...plan, chat })
      return
    }
    if (action === 'draft' && typeof value !== 'string') return false
    if (wake && floating && !inferred) openTutor(false)
    const context = recent.current?.expires > Date.now() ? recent.current : null
    const rows = recentRows(context?.memory, graph)
    const repeating = action === 'again' || action === 'slower please'
    if (repeating && context?.kind === 'recalled') action = context.offset === 0 ? 'earlier reading' : 'later reading'
    if (action === 'earlier reading' || action === 'later reading') {
      if (!floating || rows.length < 2) return tell('needPair')
      if (playing) togglePlay(true)
      const offset = action === 'earlier reading' ? 0 : 1
      const row = rows[offset].index
      remember('recalled', offset)
      return read(l => describePoint(graph.points[row], graph, l))
    }
    if (action === 'forget readings') {
      recent.current = null
      return tell('forgotReadings')
    }
    if (action === 'why') {
      if (!['reading', 'comparison', 'pair', 'recalled'].includes(context?.kind)) return 'needContext'
      action = 'compare readings'
    }
    const explainPair = action === 'explain that' && rows.length === 2 &&
      ['reading', 'pair', 'recalled'].includes(context?.kind)
    if (action === 'compare readings' || (context?.kind === 'pair' && repeating) || explainPair) {
      if (!floating) return false
      if (playing) togglePlay(true)
      if (rows.length === 2) remember('pair')
      return read(l => comparisonReply(graph, rows, l))
    }
    const contextual = followUps.has(action)
    if (contextual) {
      action = resolveFollowUp(action, context, { practice, inTable, playing })
      if (!action) return 'needContext'
      // A relative reference gets the same protections as an inferred action.
      inferred = true
      resolve = null
    }
    if (chat && playing && ['hint','describe graph','repeat question','help','list lessons','read feedback'].includes(action)) togglePlay(true)
    if (action === 'keyboard shortcuts') {
      document.querySelector('details.help').open = true
      return announce(describeKeys)
    }
    const lessons = catalog
    const pos = lessons.findIndex(item => item.id === graphId)
    const selectLesson = i => {
      if (practice || pilot || !lessons[i]) return tell('noLesson')
      changeGraph(lessons[i].id, read, chat)
    }
    const lesson = action.match(/^(?:open|select|go to) lesson (.+)$/)
    if (lesson) {
      const numbers = 'zero one two three four five six seven eight nine ten'.split(' ')
      const number = Number(lesson[1]) || numbers.indexOf(lesson[1])
      const target = number > 0 ? number - 1 : lessons.findIndex(g => (g.title[lang] || g.title.en).toLowerCase() === lesson[1])
      if (target < 0 && resolve) return resolve(action)
      if ((inferred || chat) && draft.trim()) return tell('draftProtected')
      return selectLesson(target)
    }
    const readStep = () => {
      remember('practice')
      read(l => PRACTICE_WORDS[l].steps[practice.step].instruction)
    }
    const feedback = offset => {
      const replies = tutor.turns.filter(turn => turn.role === 'tutor' && !turn.control)
      const reply = replies[replies.length - 1 - offset]
      if (!reply) return 'needContext'
      remember('feedback', offset)
      say(reply.text)
    }
    // While playing the selected row can be behind the audible cursor.
    const position = playing && !contrastOn ? engine.currentX() : null
    const cursor = position === null ? index : readingAt(position)
    const navigate = k => {
      if (!chat && action !== 'rewind reading' && !playing) return step(k)
      const row = Math.max(0, Math.min(k, last))
      if (playing) resetPlayback()
      const point = graph.points[row]
      setIndex(row)
      setPausedX(inTable ? null : point.x)
      setPlayTo(null)
      setPlayheadX(inTable ? null : point.x)
      rememberReading(row)
      logEvent('step', row)
      read(l => describePoint(point, graph, l))
    }
    if (action === 'rewind reading') return navigate(cursor - 1)
    if (action === 'current reading') {
      if (playing) togglePlay(true)
      setIndex(cursor)
      rememberReading(cursor)
      return read(l => describePoint(graph.points[cursor], graph, l))
    }
    // These destinations can only be selected by the local reference resolver.
    if (contextual) {
      switch (action) {
        case 'previous feedback': return feedback(context.offset + 1)
        case 'next feedback': return feedback(context.offset - 1)
        case 'current feedback': return feedback(context.offset)
        case 'lesson summary':
          remember('lesson')
          return read(l => `${graph.title[l] || graph.title.en}. ${graph.question[l] || graph.question.en}`)
        case 'restart graph':
          if (inTable) return false
          if (slower) setSlow(true)
          setPausedX(null)
          setContrastOn(false)
          remember('graph')
          startPlayback(graph.points[0].x, graph.points[last].x, speedFor(slower || slow))
          return logEvent('play')
        case 'explain reading': {
          const k = context.kind === 'intro' ? 0 : context.kind === 'comparison' ? context.offset : index
          remember('comparison', k)
          return read(l => explainReading(graph, Math.max(0, k - 1), k, l))
        }
        case 'explain section':
          if (playing) resetPlayback()
          if (mark.start === null || mark.end === null || mark.end <= mark.start) return 'needContext'
          remember('interval')
          return read(l => explainReading(graph, mark.start, mark.end, l))
        case 'simple introduction':
          resetPlayback()
          setIndex(0)
          remember('intro')
          return read(l => simpleIntro(graph, l, inTable))
        case 'contrast explanation': return read(l => UI[l].contrastIntro)
      }
    }
    const actions = {
      wake: () => tell('woke'),
      help: () => { remember('help'); read(l => HELP[l]) },
      'all commands': () => say(lang === 'en' ? ALL_COMMANDS : HELP[lang]),
      'open assistant': () => openTutor(),
      'close assistant': closeTutor, 'focus player': () => playerRef.current?.focus(),
      'read feedback': () => feedback(0),
      'repeat': () => say(message),
      'repeat question': () => { remember('question'); read(l => graph.question[l] || graph.question.en) },
      'describe graph': () => info(read), 'read axes': () => info(read), info: () => info(read),
      play: () => {
        if (inTable && (chat || slower)) return read(l => describeTable(graph, l))
        if (!playing && togglePlay() === false) return
        if (chat) logChat(t.playing)
      },
      pause: () => {
        if (playing) togglePlay(Boolean(chat))
        else stopSpeaking()
        if (chat) read(l => UI[l].paused)
      },
      first: () => navigate(0), last: () => navigate(last), next: () => navigate(cursor + 1), previous: () => navigate(cursor - 1),
      'table mode': () => inTable ? read(l => UI[l].tableOnMsg) : toggleTable(read),
      'sound mode': () => !inTable ? read(l => UI[l].tableOffMsg) : toggleTable(read),
      'voice on': () => !appVoice && toggleVoice(), 'voice off': () => appVoice && toggleVoice(),
      english: () => changeLang('en'), hindi: () => changeLang('hi'), kannada: () => changeLang('kn'),
      ...(!inTable && { 'mark start': () => markStart(read, cursor), 'mark end': () => markEnd(read, cursor),
        'replay section': () => replaySection(slower, read),
        'slow speed': () => slow ? read(l => UI[l].slow) : toggleSpeed(read),
        'normal speed': () => !slow ? read(l => UI[l].normal) : toggleSpeed(read) }),
      ...(!pilot && !practice && {
        'start practice': startPractice, 'skip practice': dismissPractice,
        'list lessons': () => {
          remember('lessons')
          if (chat) {
            catalogPage.current = 0
            return read(l => lessonPage(lessons, 0, l))
          }
          say(lessons.map((g,i) => (i+1) + '. ' + (g.title[lang] || g.title.en)).join('. '))
        },
        'next lesson': () => selectLesson(pos+1), 'previous lesson': () => selectLesson(pos-1),
      }),
      ...(practice && { 'read instructions': readStep, 'try step': () => tryPractice(PRACTICE_STEPS[practice.step]),
        'next step': () => practice.tried ? movePractice() : readStep(), 'previous step': () => movePractice(true),
        'finish practice': () => leavePractice(true), 'exit practice': () => leavePractice() }),
      ...(!practice && !tutor.busy && {
        hint: chat ? () => askTutor('') : askHint, compare: playContrast, 'dictate answer': toggleListening,
        draft: () => { remember('answer'); openTutor(false); setAnswer(value.slice(0,600)); announce(l => VOICE[l].drafted.replace('{said}', () => value)) },
        'clear answer': () => { recent.current = null; setAnswer(''); tell('cleared') },
        'read answer': () => { remember('answer'); say(answer || t.emptyAnswer) },
        'submit answer': () => { openTutor(false); if (!coachingOn) return tell('saveFinal'); if (answer.trim()) askTutor(answer); else say(t.emptyAnswer) },
        ...(pilot && { 'save final answer': finishPilot }),
      }),
    }
    const aliases = { 'play graph':'play', 'play the graph':'play', 'read the next reading':'next', 'read the previous reading':'previous', 'read all':'play', resume:'play', stop:'pause', 'give me a hint':'hint',
      'read question':'repeat question', 'voice commands':'help' }
    const key = Object.hasOwn(aliases, action) ? aliases[action] : action.replace(/ reading$/, '').replace(/^switch to /,'')
    if ((inferred || chat) && draft.trim() && ['next lesson', 'previous lesson'].includes(key)) return tell('draftProtected')
    if ((inferred || chat) && key === 'compare' && (!coachingOn || inTable || !tutor.offerContrast || !contrastAvailable(graph.points))) {
      return false
    }
    if (Object.hasOwn(actions, key)) return actions[key]()
    const meant = meaning(action)
    // Filler removal must never turn vague speech into a submit or clear action.
    if (meant && !['submit answer', 'clear answer'].includes(meant) && Object.hasOwn(actions, meant)) {
      return actions[meant]()
    }
    // Keep spoken graph answers local. Unrelated chatter should stay silent.
    if (!inferred && actions.draft && action.split(/\s+/).length > (lang === 'kn' ? 2 : 3) &&
        /\b(?:stopped|stationary|travelled|traveled|rested|constant|steady|because)\b|रुकी|रुका|रुके|नहीं बदली|ನಿಂತ|ನಿಂದಿತ್|ಏಕೆಂದರೆ/u.test(action)) {
      value = action
      return actions.draft()
    }
    if (resolve && !['draft', 'save final answer', 'submit answer', 'clear answer', 'dictate answer'].includes(key)) {
      return resolve(action)
    }
    return false
  }

  const voiceInputAvailable = canListen(mode) && pilot?.source !== 'participant'

  useEffect(() => {
    savePlayerPreferences({ appVoice, tableMode, slow })
  }, [appVoice, tableMode, slow])

  // Pilot: note a control press (nothing is logged outside a pilot attempt).
  function logEvent(kind, detail = '') {
    if (practice) {
      setPractice((current) => recordPracticeAction(current, kind))
      return
    }
    eventLog.current?.add(kind, detail)
  }

  // Speak a message: in English when this device has no voice for the language,
  // or when that voice stops working (it may need the internet).
  function sayAloud(makeText, wanted = lang, onEnd, rate = 0.95, onFail) {
    rate = rate === 0.95 ? speechRate.current : Math.min(rate, speechRate.current)
    const l = hasVoice(wanted) ? wanted : 'en'
    const inEnglish = () => speak(`${UI.en.noVoice[l]} ${makeText('en')}`, 'en', { onEnd, rate, onFail })
    speak(makeText(l), l, { onEnd, rate, onFail: l === 'en' ? onFail : inEnglish })
  }

  // Show a message, and speak it unless the student uses their own screen reader.
  // makeText(lang) returns the text in that language.
  function announce(makeText, forLang = lang, rate = 0.95) {
    clearTimeout(speakTimer.current) // a newer message replaces a pending one
    contrastPending.current = null
    setMessage(makeText(forLang))
    if (!appVoice) {
      // Replace identical text inside the live region so a repeat is announced.
      setAnnouncementId(id => id + 1)
      return
    }
    sayAloud(makeText, forLang, undefined, rate)
  }
  const announceRef = useRef(announce)
  useEffect(() => {
    announceRef.current = announce
  })

  function startPlayback(fromX, toX, secondsPerUnit, done) {
    contrastPending.current = null
    stopSpeaking()
    clearTimeout(speakTimer.current)
    const id = ++playbackId.current
    engine.play({
      notes,
      fromX,
      toX,
      secondsPerUnit,
      tickStep: graph.x_axis.tick_step,
      onEnd: () => {
        if (id !== playbackId.current) return
        setPlaying(false)
        setPausedX(null)
        setPlayheadX(null)
        if (done) {
          setMessage(t.end)
          return done()
        }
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

  function togglePlay(quiet = false) {
    if (inTable) {
      remember('table')
      logEvent('play', 'table')
      announce((l) => describeTable(graph, l))
      return
    }
    if (playing && contrastOn) {
      stopGraph()
      setPlaying(false)
      setContrastOn(false)
      setPlayheadX(null)
      if (quiet === true) setMessage(t.paused)
      else announce((l) => UI[l].paused)
      return
    }
    if (playing) {
      const x = stopGraph()
      setPlaying(false)
      setPausedX(x)
      setPlayheadX(x)
      if (x !== null) setIndex(readingAt(x))
      logEvent('pause')
      if (quiet === true) setMessage(t.paused)
      else announce((l) => UI[l].paused)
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
    try {
      remember('graph')
      startPlayback(from, to, speedFor(slow))
      logEvent('play')
    } catch (error) {
      if (!practice && !live) throw error
      stopGraph()
      setPlaying(false)
      setTableMode(true)
      if (live) logChat(PRACTICE_WORDS[lang].audioFallback)
      announce(l => PRACTICE_WORDS[l].audioFallback)
      return false
    }
  }

  function step(i, read) {
    const k = Math.min(Math.max(i, 0), last)
    rememberReading(k)
    if (!practice || k !== index) logEvent('step', k)
    contrastPending.current = null
    stopGraph()
    setPlaying(false)
    setPausedX(null)
    setIndex(k)
    clearTimeout(speakTimer.current)
    if (inTable) {
      const report = read || announce
      report((l) => describePoint(graph.points[k], graph, l))
      return
    }
    setPlayheadX(notes[k].x)
    try {
      engine.playTone(notes[k].freq, panAtX(notes, notes[k].x))
    } catch (error) {
      if (!practice) throw error
      setTableMode(true)
      announce((l) => `${PRACTICE_WORDS[l].audioFallback} ${describePoint(graph.points[k], graph, l)}`)
      return
    }
    speakTimer.current = setTimeout(() => {
      const report = read || announceRef.current
      report((l) => describePoint(graph.points[k], graph, l))
    }, 400)
  }

  function markStart(read = announce, row = index) {
    rememberReading(row)
    logEvent('mark_start', row)
    setMark((m) => ({ ...m, start: row }))
    read((l) => `${UI[l].sectionStart}: ${describePoint(graph.points[row], graph, l)}`)
  }

  function markEnd(read = announce, row = index) {
    rememberReading(row)
    logEvent('mark_end', row)
    setMark((m) => ({ ...m, end: row }))
    read((l) => `${UI[l].sectionEnd}: ${describePoint(graph.points[row], graph, l)}`)
  }

  function replaySection(slower = false, read = announce) {
    logEvent('replay')
    if (mark.start === null || mark.end === null || mark.end <= mark.start) {
      read((l) => UI[l].needSection)
      return
    }
    remember('section')
    if (slower) setSlow(true)
    setPausedX(null)
    startPlayback(
      graph.points[mark.start].x,
      graph.points[mark.end].x,
      speedFor(slower || slow),
    )
  }

  function toggleSpeed(read = announce) {
    const nextSlow = !slow
    logEvent('speed', nextSlow ? 'slow' : 'normal')
    setSlow(nextSlow)
    if (playing && !contrastOn) {
      // Carry on from the same place at the new speed.
      const x = stopGraph()
      startPlayback(x ?? graph.points[0].x, playTo, speedFor(nextSlow))
      return
    }
    read((l) => (nextSlow ? UI[l].slow : UI[l].normal))
  }

  function changeLang(next) {
    logEvent('lang', next)
    setLang(next)
    retryVoices()
    if (next !== 'en' && !hasVoice(next)) {
      announce((l) => (l === next ? `${UI[l].switchedLang} ${UI[l].noVoice[next]}` : UI[l].noVoice[next]), next)
    } else {
      announce((l) => UI[l].switchedLang, next)
    }
  }

  // The language list is in the top bar, outside this page (see Root.jsx).
  useEffect(() => {
    studentChange.current = changeLang
    return () => {
      studentChange.current = null
    }
  })

  function toggleVoice() {
    const next = !appVoice
    logEvent('voice', next ? 'on' : 'off')
    setAppVoice(next)
    if (next) {
      setMessage(t.voiceOnMsg)
      retryVoices()
      sayAloud((l) => UI[l].voiceOnMsg)
    } else {
      stopSpeaking()
      setMessage(t.voiceOffMsg)
    }
  }

  function info(read = announce) {
    remember('axes')
    logEvent('info')
    read((l) => describeGraph(graph, l))
  }

  function changeGraph(id, read = announce, chat = false) {
    if (practice || pilot || pilotBusy) return
    const g = graphs.find((x) => x.id === id)
    stopGraph()
    clearTimeout(speakTimer.current)
    remember('lesson')
    setDictating(false)
    onboarding.current = null
    setGraphId(id)
    setPlaying(false)
    setPausedX(null)
    setPlayheadX(null)
    setPlayTo(null)
    setIndex(0)
    setMark(NO_MARK)
    setContrastOn(false)
    contrastPending.current = null
    tutorRequest.current += 1
    if (!chat) cancelInput()
    setTutor(chat ? { ...NEW_TUTOR, turns: [{ role:'student', text:chat, control:true, question:true }] } : NEW_TUTOR)
    setAnswer('')
    setVoiceNote('')
    read((l) => `${g.title[l]}. ${g.question[l]}`)
  }

  function toggleTable(read = announce) {
    if (pilot) {
      announce((l) => UI[l].modeFixed)
      return
    }
    remember('mode')
    const next = !tableMode
    stopGraph()
    setPlaying(false)
    setContrastOn(false)
    setPausedX(null)
    setPlayheadX(null)
    setTableMode(next)
    read((l) => (next ? UI[l].tableOnMsg : UI[l].tableOffMsg))
  }

  // ----- Pilot study -----

  function resetQuestion() {
    recent.current = null
    stopGraph()
    clearTimeout(speakTimer.current)
    contrastPending.current = null
    tutorRequest.current += 1
    cancelInput()
    setPanel(false)
    setPlaying(false)
    setContrastOn(false)
    setPausedX(null)
    setPlayheadX(null)
    setPlayTo(null)
    setIndex(0)
    setMark(NO_MARK)
    setTutor(NEW_TUTOR)
    setAnswer('')
    setVoiceNote('')
  }

  // Practice is a local activity, never the selected/assessed lesson.
  function startPractice() {
    if (pilot || pilotBusy || practice) return
    resetQuestion()
    stopSpeaking()
    remember('practice')
    setPractice(newPractice())
    announce((l) => PRACTICE_WORDS[l].steps[0].instruction)
  }

  function markPracticeSeen() {
    rememberPractice()
    setSeenPractice(true)
  }

  function dismissPractice() {
    markPracticeSeen()
    playerRef.current?.focus()
  }

  function leavePractice(finished = false) {
    if (!practice) return
    if (finished && practice.step !== PRACTICE_STEPS.length - 1) return
    resetQuestion()
    stopSpeaking()
    focusAfterPractice.current = finished ? 'lesson' : 'player'
    setPractice(null)
    markPracticeSeen()
    announce((l) => PRACTICE_WORDS[l][finished ? 'done' : 'exited'])
  }

  function resetPlayback() {
    contrastPending.current = null
    setContrastOn(false)
    stopGraph()
    clearTimeout(speakTimer.current)
    stopSpeaking()
    setPlaying(false)
    setPausedX(null)
    setPlayheadX(null)
    setPlayTo(null)
  }

  function movePractice(back = false) {
    resetPlayback()
    remember('practice')
    setPractice((current) => back ? previousPractice(current) : nextPractice(current))
  }

  function tryPractice(action) {
    if (action === 'info') info()
    if (action === 'play') togglePlay()
    if (action === 'step') step(index === last ? index - 1 : index + 1)
  }

  async function startPilot(e) {
    e.preventDefault()
    if (practice || pilot || pilotBusy) return
    const problem = learnerCodeProblem(pilotForm.learner)
    if (problem) {
      setPilotNote(t.codeProblems[problem])
      return
    }
    cancelInput()
    setPilotBusy(true)
    try {
      let selected = graph
      let condition = pilotForm.condition
      let coaching = pilotForm.coaching
      if (pilotForm.source === 'participant') {
        if (judgeMode) {
          setPilotNote(TEACHER[lang].judgeParticipantBlocked)
          return
        }
        if (!pilotForm.consent) {
          setPilotNote(TEACHER[lang].consentRequired)
          return
        }
        const plan = await api.studyPlan(pilotForm.learner.trim())
        if (!plan.next_task) {
          setPilotNote(TEACHER[lang].noNextTask)
          return
        }
        selected = SAMPLES.find((g) => g.id === plan.next_task.lesson_id)
        condition = plan.next_task.condition
        coaching = plan.next_task.coaching
      }
      const attempt = await api.startAttempt({
        learner: pilotForm.learner.trim(),
        lessonId: selected.id,
        lessonRevision: selected.revision ?? null,
        condition,
        coaching: condition === 'drishti' && coaching,
        lang,
        source: pilotForm.source,
        consentConfirmed: pilotForm.consent,
      })
      resetQuestion()
      setGraphId(selected.id)
      setPilotForm((f) => ({ ...f, consent: false }))
      eventLog.current = new EventLog((events, batchId) => api.logEvents(attempt.id, events, batchId))
      setPilot({ id: attempt.id, learner: attempt.learner, condition: attempt.condition, coaching: attempt.coaching,
        source: attempt.source, stage: attempt.stage })
      setPilotNote('')
      playerRef.current?.focus()
      announce((l) => `${selected.title[l]}. ${selected.question[l]}`)
    } catch (err) {
      setPilotNote(`${t.pilotFailed} ${teacherMessage(err.message, lang)}`)
    } finally {
      setPilotBusy(false)
    }
  }

  async function finishPilot() {
    if (!pilot || pilotBusy) return
    const final = finalAnswer(answer, tutor.turns)
    if (!final) {
      setVoiceNote(t.emptyFinal)
      sayTutor((l) => UI[l].emptyFinal)
      answerRef.current?.focus()
      return
    }
    setPilotBusy(true)
    try {
      await eventLog.current?.flush() // do not silently lose evidence before completion
      const done = await api.finishAttempt(pilot.id, final)
      eventLog.current = null
      focusAfterPilot.current = true
      setPilot(null)
      resetQuestion()
      setPilotNote(pilot.source === 'participant' ? TEACHER[lang].participantSaved(formatSeconds(done.seconds, lang)) : t.pilotSaved(formatSeconds(done.seconds, lang)))
      announce((l) => UI[l].answerSaved)
    } catch (err) {
      setVoiceNote(`${t.pilotFailed} ${teacherMessage(err.message, lang)}`)
      announce((l) => TEACHER[l].finishRetry)
    } finally {
      setPilotBusy(false)
    }
  }

  // ----- Tutor -----

  // Like announce, but the text is already on the screen.
  function sayTutor(makeText) {
    contrastPending.current = null
    if (!appVoice) return // the log is a live region; the screen reader reads it
    clearTimeout(speakTimer.current)
    sayAloud(makeText)
  }

  function startLive(guided = false, byVoice = false) {
    if (!voiceInputAvailable || listening || tutor.busy || sequence.active || pilotBusy) return false
    wakeMic.current?.()
    // Unlock Web Audio on the initial tap, before later voice-only playback.
    if (window.AudioContext || window.webkitAudioContext) {
      try { engine.context() } catch { setTableMode(true) }
    }
    if (playing) togglePlay(true)
    clearTimeout(speakTimer.current)
    stopSpeaking()
    setVoiceNote('')
    openTutor(false)
    setLive(true)
    setLiveByVoice(byVoice)
    setResumeHands(false)
    if (guided) {
      catalogPage.current = 0
      onboarding.current = 'welcome'
      const welcome = l => companionPrompt('welcome', graph, l, inTable)
      logChat(welcome(lang))
      sayTutor(welcome)
    }
  }

  function interruptLive(signal, text) {
    // Invalidate pending work first. Speech cancellation can synchronously
    // fire completion callbacks in some browsers.
    sequence.detach()
    cancelIntent()
    cancelReply()
    clearTimeout(speakTimer.current)
    contrastPending.current = null
    stopSpeaking()
    if (playing) togglePlay(true)
    else stopGraph()
    if (signal === 'end') return endLive(meaning(text) !== 'stop listening')
    if (text) logChat(text, 'student')
    logChat(playing ? t.paused : v.interrupted)
  }

  // Voice control goes back on only if it started this chat and the student ended it by voice.
  function endLive(keepHands = false) {
    const back = keepHands && liveByVoice
    recent.current = null
    cancelInput()
    stopSpeaking()
    setResumeHands(back)
    setVoiceNote(back ? v.liveEndedHands : v.liveEnded)
    sayTutor(l => VOICE[l][back ? 'liveEndedHands' : 'liveEnded'])
  }

  // Use the latest lesson and draft after awaiting a model suggestion.
  const dispatchRef = useRef(null)
  useEffect(() => { dispatchRef.current = dispatchChat })
  useEffect(() => {
    if (!resolving) return
    const interrupt = () => cancelIntent()
    document.addEventListener('click', interrupt, true)
    document.addEventListener('keydown', interrupt, true)
    return () => {
      document.removeEventListener('click', interrupt, true)
      document.removeEventListener('keydown', interrupt, true)
    }
  }, [resolving, cancelIntent])

  // Guided dictation owns exactly one utterance. It must never reach
  // command classification or the tutor until the learner confirms it.
  function voiceLessonTurn(text) {
    const action = lessonCommand(text)
    if (!dictating && !action) return false
    if (playing) togglePlay(true)
    const respond = makeText => {
      logChat(makeText(lang))
      sayTutor(makeText)
      return true
    }
    const review = value => respond(l => value + '. ' + GUIDE[l].review)
    if (dictating) {
      setDictating(false)
      if (action === 'cancel') return respond(l => GUIDE[l].cancel)
      if (action === 'help' || action === 'submit' || action === 'clear' || action === 'retry') {
        return answer ? review(answer) : respond(l => GUIDE[l].help)
      }
      setAnswer(text)
      remember('answer')
      return review(text)
    }
    if (action === 'speak') {
      if (!appVoice) toggleVoice()
      else respond(l => UI[l].voiceOnMsg)
      return true
    }
    if (action === 'guide') {
      dispatchChat(text, true, {action:'guided exploration'})
      return true
    }
    if (action === 'cancel') return respond(l => GUIDE[l].cancel)
    if (action === 'submit') {
      if (!answer.trim()) return respond(l => UI[l].emptyAnswer)
      askTutor(answer)
      return true
    }
    logChat(text, 'student')
    if (action === 'capture' || action === 'retry') {
      if (answer.trim() && action !== 'retry') return review(answer)
      setDictating(true)
      return respond(l => GUIDE[l].ready)
    }
    if (action === 'clear') {
      setAnswer('')
      return respond(l => VOICE[l].cleared)
    }
    if (action === 'list' || action === 'more' || action === 'back') {
      remember('lessons')
      const page = action === 'list' ? 0 : catalogPage.current + (action === 'more' ? 1 : -1)
      catalogPage.current = Math.max(0, Math.min(Math.ceil(catalog.length / 3) - 1, page))
      return respond(l => lessonPage(catalog, catalogPage.current, l))
    }
    if (action === 'progress') return respond(l => GUIDE[l].progress(completedCount))
    if (answer.trim()) return review(answer)
    return respond(l => completed.has(lessonKey(graph)) ? GUIDE[l].complete : GUIDE[l].help)
  }

  function handleCompanion(text) {
    const step = companionTurn(onboarding.current, text)
    onboarding.current = step?.stage || null
    if (!step) return false
    if (step.guide) {
      dispatchChat(text, true, { action:'guided exploration' })
      return true
    }
    if (step.delta && appVoice) {
      speechRate.current = Math.max(0.55, Math.min(1.3, speechRate.current + step.delta))
    }
    if (step.prompt === 'basics') {
      resetPlayback()
      setIndex(0)
      remember('intro')
    }
    const reply = l => {
      const prompt = companionPrompt(step.prompt, graph, l, inTable)
      if (!step.delta || appVoice) return prompt
      const reader = companionPrompt('reader', graph, l, inTable)
      return step.stage ? reader + ' ' + prompt : reader
    }
    logChat(text, 'student')
    logChat(reply(lang))
    sayTutor(reply)
    return true
  }

  async function chatTurn(text, spoken = true) {
    cancelIntent()
    const route = routeConversation(text)
    // When nothing is playing or waiting, "stop" can only mean the chat.
    if (live && spoken && !playing && !dictating && !resolving && !tutor.busy && !sequence.active && onlyStop(text)) return endLive(true)
    if (live && route?.action === 'pause') {
      if (!spoken) setAnswer('')
      return interruptLive('interrupt', text)
    }
    if (live && route?.action === 'end') {
      sequence.cancel()
      return endLive(meaning(text) !== 'stop listening')
    }
    if (live && spoken && dictating) return voiceLessonTurn(text)
    const cancelling = /^(?:cancel|cancel sequence|stop sequence)[.!]?$/i.test(text)
    if (sequence.active && playing) {
      // A new request takes over from playback. Discard the pending steps
      // without losing the audio cursor needed by pause and reading queries.
      sequence.detach()
      if (cancelling) return dispatchChat(text, spoken, { action:'pause' })
    } else if (sequence.active) {
      if (sequence.resume && (route?.action === 'play' || /^(?:next|जारी रखो|ಮುಂದುವರಿಸಿ)[.!]?$/i.test(text))) return sequence.resume()
      if (route?.action === 'pause' || cancelling) {
        sequence.cancel()
        return dispatchChat(text, spoken, { action:'pause' })
      }
      return
    }
    if (live && spoken && !playing && handleCompanion(text)) return
    if (live && spoken && voiceLessonTurn(text)) return
    if (route || !naturalAvailable || !natural || !mayClassify(text)) {
      return dispatchChat(text, spoken, route)
    }
    const request = new AbortController()
    intentRequest.current = request
    setResolving(true)
    const timeout = setTimeout(() => request.abort(), 11000)
    let suggestion
    try {
      suggestion = suggestedRoute(await api.voiceIntent(text, lang, request.signal))
    } catch {
      // An unavailable classifier must not prevent a normal tutor turn.
    } finally {
      clearTimeout(timeout)
    }
    if (intentRequest.current !== request || document.hidden) return
    intentRequest.current = null
    setResolving(false)
    dispatchRef.current(text, spoken, request.signal.aborted ? null : suggestion)
  }

  function dispatchChat(text, spoken, route) {
    if (!floating || practice || tutor.busy || listening || pilotBusy) return
    if (route?.action === 'another reading') {
      if (playing) togglePlay(true)
      if (recentRows(recent.current?.memory, graph).length) {
        return askTutor('at ' + route.value, { spoken, display:text })
      }
      route = { notice:'needContext' }
    }
    if (!route || route.question || route.action === 'end') {
      if (playing) togglePlay(true)
      return askTutor(withoutWake(text) || text, { spoken, display:text })
    }
    if (!spoken) setAnswer('')
    logChat(text, 'student')
    const result = voiceCommand({ ...route, chat:text, typed:!spoken })
    if (result === false || result === 'needContext') {
      const key = result === false ? 'clarify' : 'needContext'
      logChat(v[key])
      sayTutor(l => VOICE[l][key])
    }
  }

  const { partial, status } = useLiveChat({
    enabled: live && panel && floating && !practice, lang, mode, busy: tutor.busy,
    playing, onInterrupt: interruptLive, onTurn: chatTurn,
    onError(key) {
      cancelInput()
      setVoiceNote(t[key])
      sayTutor(l => UI[l][key])
    },
  })

  async function askTutor(text, { spoken = false, display = text.trim() } = {}) {
    if (!coachingOn || listening || tutor.busy) return
    const said = text.trim()
    const request = ++tutorRequest.current
    const student = display ? { role:'student', text:display, question:!said } : null
    const controller = floating ? new AbortController() : null
    liveRequest.current = controller
    setTutor(tu => ({ ...tu, turns: student ? [...tu.turns, student] : tu.turns, busy:true, error:null }))
    // A follow-up hint must leave an unsent draft intact.
    if (display && !spoken) setAnswer('')
    setVoiceNote('')
    if (!live) sayTutor((l) => UI[l].thinking)
    const deadline = controller && setTimeout(() => controller.abort(), 30000)
    try {
      const reply = await api.tutorTurn({
        ...(controller && { signal: controller.signal }),
        lessonId: graph.id,
        lessonRevision: graph.revision ?? null,
        lang,
        answer: said,
        level: tutor.level,
        attemptId: pilot?.id ?? null,
      })
      if (request !== tutorRequest.current) return
      const row = reply.kind === 'reading' && Number.isFinite(reply.reading_x)
        ? graph.points.findIndex(point => point.x === reply.reading_x) : -1
      if (floating && row >= 0) {
        rememberReading(row)
        setIndex(row)
        setPausedX(inTable ? null : graph.points[row].x)
        setPlayTo(null)
        setPlayheadX(inTable ? null : graph.points[row].x)
      } else {
        if (reply.kind === 'reading') recent.current = null
        remember('feedback')
      }
      // A direct question got a direct reply: it is not the student's answer.
      const direct = said && reply.kind && reply.kind !== 'tutor'
      const verified = floating && said && !direct && reply.verdict === 'correct' && reply.evidence_status === 'verified'
      if (verified) setCompleted(previous => new Set(previous).add(lessonKey(graph)))
      const retry = ['partly', 'not_yet'].includes(reply.verdict)
      let cue = null
      if (live && verified) cue = 'complete'
      else if (live && !direct && said && retry) cue = 'retry'
      const response = cue ? reply.reply + ' ' + GUIDE[lang][cue] : reply.reply
      setTutor((tu) => ({
        turns: [...tu.turns.map(turn => direct && turn === student ? { ...turn, question:true } : turn),
          { role: 'tutor', text: response, verdict: reply.verdict }],
        level: reply.level,
        offerContrast: tu.offerContrast || reply.offer_contrast,
        busy: false,
        error: null,
      }))
      // The reply comes in one language only. If there is no voice for it, say so.
      sayTutor((l) => {
        const text = l === lang ? response : UI[l].replyOnScreen
        const status = reply.verdict === 'correct' ? UI[l].correct : reply.verdict === 'partly' ? UI[l].partly : reply.verdict === 'not_yet' ? UI[l].notYet : ''
        return status ? `${status} ${text}` : text
      })
    } catch {
      if (request !== tutorRequest.current) return
      if (live && said && !spoken) setAnswer(draft => draft || said)
      setTutor((tu) => ({ ...tu, busy: false, error: 'tutorDown' }))
      sayTutor((l) => UI[l].tutorDown)
    } finally {
      clearTimeout(deadline)
      if (controller === liveRequest.current) liveRequest.current = null
    }
  }

  function sendAnswer(e) {
    e.preventDefault()
    if (listening || pilotBusy) return
    if (!coachingOn) {
      finishPilot()
      return
    }
    if (tutor.busy) return
    if (!answer.trim()) {
      setVoiceNote(t.emptyAnswer)
      sayTutor((l) => UI[l].emptyAnswer)
      return
    }
    if (floating) chatTurn(answer.trim(), false)
    else askTutor(answer)
  }

  function askHint() {
    if (practice) return
    if (!coachingOn) {
      announce((l) => UI[l].noCoaching)
      return
    }
    openTutor(false)
    if (live && playing) togglePlay(true)
    if (!tutor.busy) askTutor('')
  }

  function toggleListening() {
    if (live || practice || !voiceInputAvailable || pilotBusy) return
    if (listening) {
      stopListening.current?.()
      return
    }
    wakeMic.current?.()
    openTutor(false)
    logEvent('listen')
    // Stop our own sound and voice, or the microphone hears them.
    contrastPending.current = null
    stopGraph()
    setPlaying(false)
    setContrastOn(false)
    stopSpeaking()
    clearTimeout(speakTimer.current)
    setListening(true)
    setVoiceNote(t.listening)
    let heard = ''
    const before = answer // what was in the box, in case the student now says "submit answer"
    stopListening.current = listen(lang, {
      mode, onStatus: () => setVoiceNote(t.thinking),
      onText: (text) => {
        heard = text
        remember('answer')
        setAnswer(text)
      },
      onEnd: (errorKey) => {
        setListening(false)
        stopListening.current = null
        const meant = coachingOn && heard && (meaning(heard) ?? command(heard, true)?.action)
        if (meant === 'submit answer' || meant === 'clear answer') {
          const sending = meant === 'submit answer'
          setAnswer(sending ? before : '')
          if (sending && before.trim()) return askTutor(before)
          const reply = (l) => (sending ? UI[l].emptyAnswer : VOICE[l].cleared)
          setVoiceNote(reply(lang))
          sayTutor(reply)
          answerRef.current?.focus()
          return
        }
        const note = (l) => (errorKey ? UI[l][errorKey] : heard ? UI[l].youSaid(heard) : UI[l].noSpeech)
        setVoiceNote(note(lang))
        sayTutor(note)
        answerRef.current?.focus()
      },
    })
  }

  function playContrast() {
    if (!coachingOn || inTable || !tutor.offerContrast || !contrastAvailable(graph.points)) return
    remember('contrast')
    logEvent('contrast')
    stopGraph()
    stopSpeaking()
    clearTimeout(speakTimer.current)
    setPlaying(false)
    setContrastOn(false)
    setPausedX(null)
    setMessage(t.contrastIntro)
    const steady = withFrequencies(contrastVersion(graph.points))
    const first = graph.points[0].x
    // The sound starts once the introduction has been spoken. Any other
    // key press or message in between cancels it.
    const token = {}
    contrastPending.current = token
    const start = () => {
      if (contrastPending.current !== token) return
      contrastPending.current = null
      const id = ++playbackId.current
      engine.play({
        notes: steady,
        fromX: first,
        toX: graph.points[last].x,
        secondsPerUnit: speedFor(slow),
        tickStep: graph.x_axis.tick_step,
        onEnd: () => {
          if (id !== playbackId.current) return
          setPlaying(false)
          setContrastOn(false)
          setPlayheadX(null)
          announceRef.current((l) => UI[l].contrastDone)
        },
      })
      setPlaying(true)
      setContrastOn(true)
    }
    if (appVoice) {
      sayAloud((l) => UI[l].contrastIntro, lang, start)
      setTimeout(start, 15000) // in case the browser never says the voice finished
    } else {
      setTimeout(start, 1500) // time for the screen reader to begin
    }
  }


  // Keyboard controls. We use the physical key (event.code), so they also
  // work when the keyboard is set to a Hindi layout.
  function onKey(e, elsewhere = false) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (practice && e.key === 'Escape') {
      e.preventDefault()
      practiceHeadingRef.current?.focus()
      return
    }
    const tag = e.target.tagName
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return
    if ((tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A') && (e.code === 'Space' || e.code === 'Enter')) return
    const soundOnly = (action) => () => (inTable ? announce((l) => UI[l].notInTable) : action())
    const actions = {
      Space: togglePlay,
      ArrowRight: () => step(index + 1),
      ArrowLeft: () => step(index - 1),
      Home: () => step(0),
      End: () => step(last),
      BracketLeft: soundOnly(markStart),
      BracketRight: soundOnly(markEnd),
      KeyI: info,
      KeyQ: () => announce((l) => graph.question[l] || graph.question.en),
      KeyN: nextGraph,
      KeyJ: () => announce(describeKeys),
      KeyF: () => live ? endLive() : (handsFree.current ? handsFree.current() : announce((l) => VOICE[l].handsUnavailable)),
      KeyR: soundOnly(replaySection),
      KeyS: soundOnly(toggleSpeed),
      KeyT: toggleTable,
      KeyL: () => changeLang(nextLanguage(lang)),
      KeyV: toggleVoice,
      KeyA: () => openTutor(),
      KeyH: askHint,
      KeyC: playContrast,
      KeyM: () => !practice && voiceInputAvailable && !tutor.busy && toggleListening(),
    }
    // Fallback by typed character, for keyboards that report no key code.
    const byChar = {
      ' ': 'Space',
      '[': 'BracketLeft',
      ']': 'BracketRight',
      i: 'KeyI',
      q: 'KeyQ',
      n: 'KeyN',
      f: 'KeyF',
      j: 'KeyJ',
      r: 'KeyR',
      s: 'KeyS',
      l: 'KeyL',
      v: 'KeyV',
      t: 'KeyT',
      a: 'KeyA',
      h: 'KeyH',
      c: 'KeyC',
      m: 'KeyM',
    }
    const action = actions[e.code] || actions[byChar[e.key?.toLowerCase()]]
    if (action) {
      e.preventDefault()
      if (elsewhere && !practice) playerRef.current?.focus() // so Space and the arrows work next
      action()
    }
  }

  function nextGraph() {
    if (practice || pilot || pilotBusy) return announce((l) => VOICE[l].noLesson)
    const lessons = [...SAMPLES, ...teacherGraphs]
    changeGraph(lessons[(lessons.findIndex((g) => g.id === graphId) + 1) % lessons.length].id)
  }

  // ----- Spoken guidance: for students who cannot see the page and have no screen reader -----

  function sayWelcome() {
    sayTutor((l) => UI[l].spokenWelcome(graph.question[l] || graph.question.en))
  }

  // Browsers allow no sound before the first key press or tap, so that one
  // starts the welcome. While the app voice is on, the letter keys then work
  // everywhere on the page. With a screen reader (app voice off) they work only
  // in the graph player, because the screen reader uses the same letters.
  function onPageKey(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    byTab.current = e.key === 'Tab'
    if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock|Escape|F\d+)$/.test(e.key)) return
    const control = e.target.closest?.(CONTROLS)
    const inPlayer = playerRef.current?.contains(e.target)
    const first = !started.current
    started.current = true
    if (!appVoice || inPlayer) return
    if (first && (!control || e.key === 'Tab')) {
      byTab.current = false // the welcome is more use than the first control's name
      if (e.key !== 'Tab') {
        e.preventDefault()
        playerRef.current?.focus()
      }
      // F twice must work from the very first key, so F is never used up by the welcome.
      if (e.key.toLowerCase() === 'f') handsFree.current?.()
      else sayWelcome()
      return
    }
    if (e.key !== 'Home' && e.key !== 'End') onKey(e, true)
  }

  function onPageClick(e) {
    byTab.current = false
    const first = !started.current
    started.current = true
    if (first && appVoice && !e.target.closest?.(CONTROLS)) sayWelcome()
  }

  // Say the name of each control the Tab key reaches.
  function onPageFocus(e) {
    if (!byTab.current) return
    byTab.current = false
    if (!appVoice || listening) return
    const name = controlName(e.target, t)
    if (name) sayTutor((l) => (l === lang ? name : UI[l].noControlName))
  }

  const pageEvents = useRef({})
  useEffect(() => {
    pageEvents.current = { onPageKey, onPageClick, onPageFocus }
  })
  useEffect(() => {
    const key = (e) => pageEvents.current.onPageKey(e)
    const click = (e) => pageEvents.current.onPageClick(e)
    const focus = (e) => pageEvents.current.onPageFocus(e)
    window.addEventListener('keydown', key)
    window.addEventListener('click', click, true)
    document.addEventListener('focusin', focus)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('click', click, true)
      document.removeEventListener('focusin', focus)
    }
  }, [])

  // Pilot: send logged key presses every 5 seconds, and when the page is hidden.
  useEffect(() => {
    if (!pilot) return undefined
    const flush = () => eventLog.current?.flush().catch(() => {})
    const id = setInterval(flush, 5000)
    const onHide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [pilot])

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

  // Revalidate uploaded lessons, including after returning to the tab. A pilot
  // pins its lesson by preventing server-side unlock until the attempt ends.
  const updateLessons = useRef(null)
  useEffect(() => {
    updateLessons.current = (lessons, offline) => {
      setSamplesOnly(offline)
      if (pilot || pilotBusy || practice) return
      const current = graphs.find((g) => g.id === graphId)
      const next = lessons.find((g) => g.id === graphId)
      if (!MOTION_IDS.has(graphId) && (!next || JSON.stringify(current) !== JSON.stringify(next))) {
        sequence.cancel()
        resetQuestion()
        stopSpeaking()
        setGraphId(SAMPLES[0].id)
        announce((l) => TEACHER[l].lessonWithdrawn)
      }
      const updated = [...lessons, ...SAMPLES]
      if (JSON.stringify(graphs) !== JSON.stringify(updated)) setGraphs(updated)
    }
  })

  useEffect(() => {
    setBackendVoices(health?.voices ?? [])
  }, [health])

  // Load the graphs the teacher has locked. Without the backend, the samples still work.
  useEffect(() => {
    let live = true
    let version = 0
    const refresh = () => {
      const current = ++version
      api.lessons().then(
        (lessons) => live && current === version && updateLessons.current?.(lessons, false),
        () => live && current === version && updateLessons.current?.([], true),
      )
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    if (!pilot && focusAfterPilot.current) {
      focusAfterPilot.current = false
      const target = pilotSetupRef.current || playerRef.current
      target?.focus()
    }
  }, [pilot])

  // A long conversation scrolls inside its own box: keep the newest message in view.
  const turnsRef = useRef(null)
  useEffect(() => {
    if (turnsRef.current) turnsRef.current.scrollTop = turnsRef.current.scrollHeight
  }, [tutor.turns, tutor.busy, tutor.error, partial])

  // Asking once makes the browser load its voices, so they are ready later.
  useEffect(() => {
    hasVoice(lang)
  }, [lang])

  useEffect(() => {
    if (practice || !focusAfterPractice.current) return
    const target = focusAfterPractice.current === 'lesson' ? lessonSelectRef.current : playerRef.current
    focusAfterPractice.current = null
    target?.focus()
  }, [practice])

  useEffect(() => {
    return () => {
      stopGraph()
      clearTimeout(speakTimer.current)
      stopSpeaking()
      stopListening.current?.cancel()
      tutorRequest.current++
      intentRequest.current?.abort()
      intentRequest.current = null
      liveRequest.current?.abort()
    }
  }, [stopGraph])

  return (
    <div className="app">
      <div className="page-head">
        <h1>{t.tagline}</h1>
        {floating && !live && voiceInputAvailable && (
          <div className="voice-entry">
            <button className="primary start-lesson" type="button" aria-describedby="voice-entry-policy"
              disabled={listening || tutor.busy || sequence.active || pilotBusy} onClick={() => startLive(true)}>
              <Icon name="speak" />{guide.start}
            </button>
            <p id="voice-entry-policy">{guide.intro} {v[mode === 'local' ? 'policyLocal' : mode === 'cloud' ? 'policyCloud' : 'policyBrowser']}</p>
          </div>
        )}
        {appVoice && !live && <p className="note">{t.startHint}</p>}
      </div>

      <main id="main-content" tabIndex={-1}>
        {pilot?.source !== 'participant' && !live && (
          <HandsFree playing={playing}
            key={(accountName || 'guest') + voiceMode}
            naturalAvailable={naturalAvailable} natural={natural} setNatural={setNatural}
            recent={recent} sequence={sequence} hands={handsFree} say={sayTutor} resume={resumeHands} onResumed={handsResumed}
            scope={JSON.stringify([graphId, practice?.step, inTable])}
            lang={lang} mode={mode} cloud={useCloud} setCloud={voiceMode === 'cloud' ? setCloud : null}
            paused={listening || tutor.busy || pilotBusy} run={voiceCommand} mic={wakeMic}
          />
        )}
        {!pilot && (
          <PracticeGuide
            lang={lang} session={practice} seen={seenPractice} disabled={pilotBusy}
            introRef={practiceIntroRef} headingRef={practiceHeadingRef}
            appVoice={appVoice} inTable={inTable} playing={playing} atLast={index === last}
            onStart={startPractice} onDismiss={dismissPractice}
            onExit={() => leavePractice()} onFinish={() => leavePractice(true)}
            onNext={() => movePractice()} onBack={() => movePractice(true)}
            onRead={() => {
              resetPlayback()
              announce((l) => PRACTICE_WORDS[l].steps[practice.step].instruction)
            }}
            onFocus={() => playerRef.current?.focus()} onTry={tryPractice} onVoice={toggleVoice}
          />
        )}
        {!practice && <div className="start">
          <label className="field">
            <span>{t.graph}</span>
            <select ref={lessonSelectRef} value={graphId} onChange={(e) => changeGraph(e.target.value)} disabled={Boolean(pilot) || pilotBusy}>
              <optgroup label={t.motionLibrary}>
                {SAMPLES.map((g) => (
                  <option key={g.id} value={g.id}>{g.title[lang] || g.title.en}</option>
                ))}
              </optgroup>
              {teacherGraphs.length > 0 && (
                <optgroup label={t.teacherGraphs}>
                  {teacherGraphs.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title[lang] || g.title.en || g.question[lang] || g.question.en}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          {pilot ? (
            <p className="pilot-bar" role="status">
              <strong>
                {TEACHER[lang].studySource[pilot.source]} · {t.pilotOn}: {pilot.learner} · {t.condShort[pilot.condition]}
                {pilot.condition === 'drishti' && ` · ${t.coachingShort(pilot.coaching)}`}
              </strong>{' '}
              {t.timing}
            </p>
          ) : (
            canTeach && !samplesOnly && (
              <details className="pilot-setup">
                <summary ref={pilotSetupRef}>{t.pilotTitle}</summary>
                <p className="hint-text">{TEACHER[lang].pilotAuthHelp} <a href="#/teacher" target="_blank" rel="noopener">{TEACHER[lang].signInTitle}</a></p>
                <form onSubmit={startPilot}>
                  <label className="field">
                    <span>{t.learnerCode}</span>
                    <input
                      value={pilotForm.learner}
                      maxLength={20}
                      autoComplete="off"
                      aria-describedby="learner-hint"
                      onChange={(e) => setPilotForm((f) => ({ ...f, learner: e.target.value }))}
                    />
                  </label>
                  <p id="learner-hint" className="hint-text">
                    {t.learnerHint}
                  </p>
                  <label className="field">
                    <span>{TEACHER[lang].evidenceSource}</span>
                    <select value={pilotForm.source} disabled={pilotBusy}
                      onChange={(e) => setPilotForm((f) => ({ ...f, source: e.target.value, consent: false }))}>
                      {['rehearsal', 'participant'].map((source) => <option key={source} value={source} disabled={judgeMode && source === 'participant'}>{TEACHER[lang].studySource[source]}</option>)}
                    </select>
                  </label>
                  {judgeMode && <p className="hint-text">{TEACHER[lang].judgeParticipantBlocked}</p>}
                  {pilotForm.source === 'participant' ? (
                    <>
                      <p className="hint-text">{TEACHER[lang].participantPlanHelp}</p>
                      {tutorMode !== 'offline' && <p role="status">{TEACHER[lang].participantOffline}</p>}
                      <label className="choice">
                        <input type="checkbox" checked={pilotForm.consent} required disabled={pilotBusy}
                          onChange={(e) => setPilotForm((f) => ({ ...f, consent: e.target.checked }))} />
                        {TEACHER[lang].consentLabel}
                      </label>
                    </>
                  ) : <>
                  <fieldset>
                    <legend>{t.conditionLabel}</legend>
                    {['drishti', 'table'].map((c) => (
                      <label key={c} className="choice">
                        <input
                          type="radio"
                          name="condition"
                          value={c}
                          checked={pilotForm.condition === c}
                          onChange={() => setPilotForm((f) => ({ ...f, condition: c }))}
                        />{' '}
                        {c === 'drishti' ? t.condDrishti : t.condTable}
                      </label>
                    ))}
                  </fieldset>
                  <label className="choice">
                    <input
                      type="checkbox"
                      checked={pilotForm.condition === 'drishti' && pilotForm.coaching}
                      disabled={pilotForm.condition === 'table'}
                      onChange={(e) => setPilotForm((f) => ({ ...f, coaching: e.target.checked }))}
                    />{' '}
                    {t.coachingLabel}
                  </label>
                  </>}
                  <button type="submit" className="primary" disabled={pilotBusy || (pilotForm.source === 'participant' && (judgeMode || !pilotForm.consent || tutorMode !== 'offline'))}>
                    {t.startPilot}
                  </button>
                </form>
              </details>
            )
          )}
        </div>}
        {!practice && samplesOnly && <p className="note">{t.samplesOnly}</p>}
        {!practice && <p className="note" role="status">
          {pilotNote}
        </p>}

        <section className="question" aria-label={t.question}>
          <h2>{t.question}</h2>
          <p>{graph.question[lang]}</p>
        </section>

        <div className={pilot ? 'workspace' : 'workspace solo'}>
          <div className="listen-side">
            <div
              ref={playerRef}
              className="player"
              role={inTable ? 'region' : 'application'}
              tabIndex={0}
              onKeyDown={onKey}
              aria-label={practice ? PRACTICE_WORDS[lang].playerLabel : t.playerLabel}
            >
              {inTable ? (
                <ReadingsTable graph={graph} lang={lang} index={index} />
              ) : (
                <GraphPicture
                  graph={graph}
                  lang={lang}
                  label={t.graphPicture}
                  index={index}
                  playheadX={playheadX}
                  mark={mark}
                />
              )}
              <p className="status" aria-live={appVoice ? 'off' : 'polite'}>
                <span key={announcementId}>{message}</span>
              </p>
            </div>

            <div className="controls player-controls" role="group" aria-label={t.keysTitle}>
              {practice && <button type="button" onClick={() => practiceHeadingRef.current?.focus()}>{PRACTICE_WORDS[lang].returnToGuide} <kbd>Esc</kbd></button>}
              <div className="group" role="group" aria-labelledby="group-listen">
                <p className="group-title" id="group-listen">{t.groupListen}</p>
                <div className="group-buttons">
                  <button className="primary play" onClick={togglePlay}>
                    <Icon name={!inTable && playing ? 'pause' : 'play'} />{inTable ? t.readAll : playing ? t.pause : t.play} <kbd>Space</kbd>
                  </button>
                  <button onClick={() => step(index - 1)}><Icon name="previous" />{t.prev} <kbd>←</kbd></button>
                  <button onClick={() => step(index + 1)}><Icon name="next" />{t.next} <kbd>→</kbd></button>
                  <button onClick={() => info()}><Icon name="info" />{t.info} <kbd>I</kbd></button>
                </div>
              </div>
              {!inTable && (
                <div className="group" role="group" aria-labelledby="group-section">
                  <p className="group-title" id="group-section">{t.groupSection}</p>
                  <div className="group-buttons">
                    <button onClick={() => markStart()}>{t.markStart} <kbd>[</kbd></button>
                    <button onClick={() => markEnd()}>{t.markEnd} <kbd>]</kbd></button>
                    <button onClick={() => replaySection()}><Icon name="replay" />{t.replay} <kbd>R</kbd></button>
                  </div>
                </div>
              )}
              <div className="group" role="group" aria-labelledby="group-settings">
                <p className="group-title" id="group-settings">{t.groupSettings}</p>
                <div className="group-buttons">
                  {!inTable && (
                    <button onClick={() => toggleSpeed()} aria-pressed={slow}>
                      <Icon name="speed" />{slow ? t.speedSlow : t.speedNormal} <kbd>S</kbd>
                    </button>
                  )}
                  <button onClick={toggleVoice} aria-pressed={!appVoice}>
                    <Icon name={appVoice ? 'voiceOn' : 'voiceOff'} />{appVoice ? t.voiceOn : t.voiceOff} <kbd>V</kbd>
                  </button>
                  {!pilot && (
                    <button onClick={() => toggleTable()} aria-pressed={tableMode}>
                      <Icon name="table" />{tableMode ? t.tableOn : t.tableOff} <kbd>T</kbd>
                    </button>
                  )}
                </div>
              </div>
            </div>

          </div>

          {!practice && <section id="assistant" hidden={floating && !panel} className={floating ? `tutor floating ${place.side}` : 'tutor'} aria-labelledby="tutor-title" onKeyDown={e => { if (floating && e.key === 'Escape') closeTutor() }}>
            {floating && <button className="dismiss" aria-label={VOICE[lang].closeAssistant} onClick={closeTutor}>×</button>}
            {coachingOn && <img className="robot" src={`/robot/${robotPose(tutor, listening)}.webp`} alt="" width="104" height="104" />}
            <h2 id="tutor-title">{coachingOn ? t.tutorTitle : t.answerLabel}</h2>
            {floating && voiceInputAvailable ? (
              <div className="live-chat">
                <div className="live-actions">
                  <button className="primary live-toggle" type="button" aria-describedby="live-policy"
                    disabled={!live && (listening || tutor.busy || sequence.active || pilotBusy)}
                    onClick={() => live ? endLive() : startLive()}>
                    <Icon name={live ? 'stop' : 'speak'} />{live ? v.endLive : v.startLive}
                  </button>
                  {live && (playing || sequence.active || resolving || tutor.busy || status === 'speaking') ? (
                    <button type="button" className="interrupt" data-voice-interrupt="true" onClick={() => interruptLive()}>
                      <Icon name="stop" />{playing ? t.pause : v.interrupt}
                    </button>
                  ) : !inTable && <button type="button" disabled={sequence.active} onClick={() => togglePlay()}>
                    {playing ? t.pause : t.play}
                  </button>}
                </div>
                {live && <div className="live-status" role="status" aria-live="off">
                  {resolving ? v.resolving : tutor.busy ? t.thinking : status === 'listening' ? t.listening : v[status]}
                </div>}
                {live && sequence.active && <div className="live-actions">
                  <span>{v.sequence} {sequence.position.join(' / ')}</span>
                  <button type="button" onClick={sequence.cancel}>{v.cancelSequence}</button>
                  {sequence.resume && <button type="button" data-voice-continue="true" onClick={sequence.resume}>{v.continueSequence}</button>}
                </div>}
                {live && naturalAvailable && <label className="choice">
                  <input type="checkbox" checked={natural} disabled={resolving} onChange={e => setNatural(e.target.checked)} />
                  {v.natural}
                </label>}
                {live && <p className="voice-progress">{dictating ? guide.ready : guide.progress(completedCount)}</p>}
                <p id="live-policy" className="hint-text">{v.liveHelp} {!live && v[mode === 'local' ? 'policyLocal' : mode === 'cloud' ? 'policyCloud' : 'policyBrowser']}</p>
              </div>
            ) : <p className="hint-text">{coachingOn ? t.tutorIntro : t.coachingOffIntro}</p>}
            {pilot?.source === 'participant' && <p className="hint-text">{TEACHER[lang].noAnswerHelp}</p>}

            {coachingOn && (
              <ol ref={turnsRef} className="turns" role="log" aria-live={appVoice ? 'off' : 'polite'} aria-label={t.tutorTitle}>
                {tutor.turns.map((turn, i) => (
                  <li key={i} className={`from-${turn.role}`}>
                    <strong>{turn.role === 'student' ? t.you : t.tutor}:</strong>{' '}
                    {turn.verdict === 'correct' && <span className="correct">{t.correct} </span>}
                    {turn.verdict === 'partly' && <span className="tutor-feedback">{t.partly} </span>}
                    {turn.verdict === 'not_yet' && <span className="tutor-feedback">{t.notYet} </span>}
                    {turn.text}
                  </li>
                ))}
                {live && partial && <li className="from-student live-partial" aria-hidden="true"><strong>{t.you}:</strong> {partial}</li>}
                {tutor.busy && <li className="from-tutor busy">{t.thinking}</li>}
                {tutor.error && <li className="from-tutor error">{t[tutor.error]}</li>}
              </ol>
            )}

            <form className="answer" onSubmit={sendAnswer}>
              <label htmlFor="answer">{coachingOn ? t.askLabel : t.answerLabel}</label>
              <div className="answer-row">
                <input
                  id="answer"
                  ref={answerRef}
                  type="text"
                  value={answer}
                  maxLength={600}
                  autoComplete="off"
                  onChange={(e) => { setDictating(false); setAnswer(e.target.value) }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return
                    playerRef.current?.focus()
                    if (!floating) sayTutor((l) => UI[l].backAtGraph) // closeTutor says it otherwise
                  }}
                />
                {voiceInputAvailable && !live && (
                  <button
                    type="button"
                    className={listening ? 'mic listening' : 'mic'}
                    onClick={toggleListening}
                    aria-pressed={listening}
                    disabled={tutor.busy}
                  >
                    <Icon name={listening ? 'stop' : 'speak'} />{listening ? t.stopListening : t.speakAnswer} <kbd>M</kbd>
                  </button>
                )}
                <button type="submit" className="primary" disabled={listening || tutor.busy || pilotBusy}>
                  {coachingOn ? <><Icon name="send" />{t.send}</> : t.saveFinal}
                </button>
              </div>
              <p className="voice-note" aria-live={appVoice ? 'off' : 'polite'}>
                {voiceNote}
              </p>
            </form>

            <div className="controls">
              {!voiceInputAvailable && <p className="note">{pilot?.source === 'participant' ? TEACHER[lang].participantVoiceOff : t.noListen}</p>}
              {coachingOn && (
                <button onClick={askHint} disabled={listening || tutor.busy}>
                  <Icon name="hint" />{t.hint} <kbd>H</kbd>
                </button>
              )}
              {coachingOn && !inTable && tutor.offerContrast && contrastAvailable(graph.points) && (
                <button onClick={playContrast}>
                  {t.contrast} <kbd>C</kbd>
                </button>
              )}
              {floating && (
                <button type="button" onClick={() => movePlace({ ...place, side: place.side === 'left' ? 'right' : 'left' })}>
                  <Icon name={place.side === 'left' ? 'toRight' : 'toLeft'} />{place.side === 'left' ? VOICE[lang].toRight : VOICE[lang].toLeft}
                </button>
              )}
              {coachingOn && tutor.level > 0 && (
                <span className="hint-count">
                  {t.hintLevel(tutor.level)} · {t.hintStages[tutor.level - 1]}
                  <span className="hint-dots" aria-hidden="true">
                    {[1, 2, 3, 4].map((n) => (
                      <span key={n} className={n <= tutor.level ? 'on' : undefined} />
                    ))}
                  </span>
                </span>
              )}
              {pilot && coachingOn && (
                <button className="finish" onClick={finishPilot} disabled={listening || tutor.busy || pilotBusy}>
                  {t.finish}
                </button>
              )}
            </div>

            <p className="privacy">
              {coachingOn && (tutorMode === 'offline' ? t.privacyOffline : t.privacyGemini)}{' '}
              {pilot && t.privacyPilot} {voiceInputAvailable && !live && (mode === 'local' ? 'Audio is transcribed on the Drishti server.' : mode === 'cloud' ? 'Audio goes to Gemini for transcription.' : t.privacyVoice)}
            </p>
          </section>}
        </div>

        {floating && !panel && <AssistantButton place={place} onPlace={movePlace} onOpen={() => openTutor()} picture={`/robot/${restingRobot()}.webp`}>{t.tutorTitle}</AssistantButton>}
        <details className="help">
          <summary>{t.keysTitle}</summary>
          <p className="shortcut-note">{PRACTICE_WORDS[lang].shortcutHelp}</p>
          <div className="key-groups">
            {KEY_GROUPS.map(({ title, from, to }) => (
              <section key={title} aria-labelledby={`keys-${title}`}>
                <h2 id={`keys-${title}`}>{t[title]}</h2>
                <dl>
                  {t.keys.slice(from, to).map(([key, what]) => (
                    <div key={key}>
                      <dt>
                        <kbd>{key}</kbd>
                      </dt>
                      <dd>{what}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </details>
      </main>
    </div>
  )
}
