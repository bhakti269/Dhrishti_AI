import { api } from './api.js'

function Recognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

export function canListen(mode) {
  return !mode ? Recognition() !== null : Boolean(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder)
}

// Turn the browser's error codes into our message keys (see words.js).
// 'network' means the speech service could not be reached: no internet, or a
// browser without one (for example a browser built into another app).
const ERRORS = {
  'not-allowed': 'micBlocked',
  'service-not-allowed': 'micBlocked',
  'audio-capture': 'noMic',
  'no-speech': 'noSpeech',
  network: 'listenNetwork',
  'language-not-supported': 'listenLanguage',
}

// The message key for a browser error code. 'aborted' means we stopped it ourselves.
export function errorKeyFor(code) {
  if (code === 'aborted') return null
  return ERRORS[code] ?? 'listenFailed'
}

const locales = lang => lang === 'en' ? ['en-IN', 'en-US', 'en-GB'] : [lang + '-IN']

// Remember a failed on-device startup for the rest of this page visit.
let offlineFails = false

async function pack(lang, install = false) {
  const R = Recognition()
  if (!R?.available) return null
  for (const locale of locales(lang)) {
    const options = { langs: [locale], processLocally: true }
    const state = await R.available(options).catch(() => 'unavailable')
    if (state === 'available') return locale
    if (install && state === 'downloadable' && await R.install(options)) return locale
  }
  return null
}

export async function installSpeech(lang) {
  try { return Boolean(await pack(lang, true)) } catch { return false }
}

// "From 30 to 50" is often written down as "from 3250".
const tidy = text => text.replace(/\bfrom (?:a )?([1-9])2([1-9]0)\b/gi, 'from $10 to $2')

// Give longer spoken requests room to finish without making every short
// command wait for the full clip. Only measure loudness, never play mic audio.
function watchSilence(stream, stop, onVoice, live, interrupting) {
  let context, interval
  function release() {
    clearInterval(interval)
    context?.close().catch(() => {})
    context = null
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return release
    context = new AudioContext()
    const analyser = context.createAnalyser()
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let voiced = 0, quiet = 0
    interval = setInterval(() => {
      if (context.state !== 'running') return
      analyser.getFloatTimeDomainData(samples)
      let power = 0
      for (const sample of samples) power += sample * sample
      release.measured = true
      if (power / samples.length > 0.0001) {
        release.heard = true
        if (++voiced >= 2) onVoice?.()
        quiet = 0
      } else if (voiced >= (live ? 2 : 3) && ++quiet >= (interrupting ? 3 : live ? 8 : 10)) stop()
    }, 100)
  } catch {
    release() // Metering is optional. The hard recording limit still applies.
  }
  return release
}

// Native speech and bounded MediaRecorder sessions share one cancellable handle.
export function listen(lang, { onText, onEnd, mode, live = false, interrupting = false, commands = false, controlsOnly = false, more, onStatus = () => {} }) {
  let said = '', hold // the first part of an answer that is still being spoken
  let done = false, recognition, stream, recorder, timer, releaseMeter, stopping = false
  const controller = new AbortController()
  function release() {
    clearTimeout(timer)
    clearTimeout(hold)
    releaseMeter?.()
    stream?.getTracks().forEach(track => track.stop())
  }
  function finish(error = null) {
    if (done) return
    done = true
    release()
    onEnd(error)
  }
  async function record() {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } })
    if (done) return release()
    recorder = new MediaRecorder(stream)
    const chunks = []
    const clip = () => new Blob(chunks, { type: recorder.mimeType.split(';')[0] })
    // Only local Whisper gets previews. Use the full WebM prefix (including
    // the header) and serialize requests because Whisper has one worker.
    let preview, voiced = false
    const previews = live && mode === 'local'
    recorder.ondataavailable = e => {
      if (done || !e.data.size) return
      chunks.push(e.data)
      if (!previews || stopping || preview || !voiced) return
      voiced = false
      preview = api.transcribe(clip(), lang, controller.signal, mode, false)
        .then(({ text }) => { if (!done && !stopping && text) onText(text, false) })
        .catch(() => {}) // Some encoders only finalize the container at stop.
        .finally(() => { preview = null })
    }
    recorder.onerror = () => finish('listenFailed')
    recorder.onstop = async () => {
      release()
      if (done) return
      if (live && releaseMeter?.measured && !releaseMeter.heard) return finish('noSpeech')
      onStatus('processing')
      timer = setTimeout(() => { controller.abort(); finish('transcriptionFailed') }, 30000)
      try {
        if (preview) await preview
        if (done) return
        const blob = clip()
        const { text } = await api.transcribe(blob, lang, controller.signal, mode, commands)
        if (!done && text) onText(text)
        finish(text ? null : 'noSpeech')
      } catch { finish('transcriptionFailed') }
    }
    if (previews) recorder.start(interrupting ? 700 : 1400)
    else recorder.start()
    if (interrupting || ((commands || live) && !controlsOnly)) releaseMeter = watchSilence(stream, stop, () => { voiced = true }, live, interrupting)
    timer = setTimeout(stop, controlsOnly ? 2000 : interrupting ? 3000 : 12000)
  }
  async function begin() {
    if (done) return
    if (mode) {
      if (!globalThis.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return finish('listenFailed')
      return record()
    }
    const R = Recognition()
    if (!R) return finish('listenFailed')
    const locale = offlineFails ? null : await pack(lang)
    if (done) return
    recognize(R, locale)
  }
  // Browsers end a result at a short pause, often in the middle of a sentence.
  // `more` says which text may go on. Listen a little longer and join the parts.
  function conclude() {
    if (done) return
    if (recognition) recognition.onresult = recognition.onend = recognition.onerror = null
    try { recognition?.abort() } catch { /* already closed */ }
    onText(said, true)
    finish()
  }
  function waitForMore(ms) {
    clearTimeout(hold)
    hold = setTimeout(conclude, ms)
  }
  function recognize(R, locale) {
    let started = false
    function ended(code) {
      if (said && !done) {
        if (code || stopping) return conclude()
        clearTimeout(timer)
        recognition.onend = recognition.onerror = null
        return recognize(R, locale)
      }
      if (started || stopping || done || code === 'not-allowed' || code === 'aborted') return finish(code ? errorKeyFor(code) : null)
      if (!locale) return finish(code ? errorKeyFor(code) : 'micStuck')
      offlineFails = true
      clearTimeout(timer)
      recognition.onend = recognition.onerror = null
      recognize(R, null)
    }
    recognition = new R()
    recognition.onstart = () => { started = true }
    if (locale) recognition.processLocally = true
    recognition.lang = locale || lang + '-IN'
    recognition.interimResults = !commands || Boolean(more)
    recognition.continuous = false
    recognition.onresult = e => {
      started = true
      const final = Array.from(e.results).every(r => r.isFinal)
      const part = Array.from(e.results).filter(r => !commands || r.isFinal).map(r => r[0].transcript).join(' ')
      if (done) return
      if (said && !final) waitForMore(8000) // still talking
      if (!part) return
      const text = tidy(`${said} ${part}`.trim())
      if (final && !stopping && more?.(text)) {
        said = text.slice(0, 600)
        onText(said, false)
        return waitForMore(1500)
      }
      if (final) { said = ''; clearTimeout(hold) }
      if (live) {
        onText(text.slice(0, 600), final)
        if (final) stop()
      } else onText(text.slice(0, 600))
    }
    recognition.onspeechstart = () => { if (said) waitForMore(2000) }
    recognition.onerror = e => ended(e.error)
    recognition.onend = () => ended()
    recognition.start()
    if (!done) timer = setTimeout(stop, 15000)
  }
  function stop() {
    if (done || stopping) return
    stopping = true
    clearTimeout(timer)
    if (recorder?.state === 'recording') recorder.stop()
    else if (recognition) {
      timer = setTimeout(() => finish(), 1500)
      try { recognition.stop() } catch { finish() }
    } else finish()
  }
  stop.cancel = () => {
    done = true
    controller.abort()
    release()
    try { recognition?.abort() } catch { /* already closed */ }
  }
  Promise.resolve().then(begin).catch(e => finish(e.name === 'NotAllowedError' ? 'micBlocked' : e.name === 'NotFoundError' ? 'noMic' : 'listenFailed'))
  return stop
}
