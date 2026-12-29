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

// Chrome can report its offline engine as available and still end every attempt
// without opening the microphone. After one such attempt, use its normal engine.
let offlineFails = false

// Native speech and bounded MediaRecorder sessions share one cancellable handle.
export function listen(lang, { onText, onEnd, mode, commands = false, onStatus = () => {} }) {
  let done = false, recognition, stream, recorder, timer, stopping = false
  const controller = new AbortController()
  function release() {
    clearTimeout(timer)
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
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
    recorder.onerror = () => finish('listenFailed')
    recorder.onstop = async () => {
      release()
      if (done) return
      onStatus('processing')
      timer = setTimeout(() => { controller.abort(); finish('transcriptionFailed') }, 30000)
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType.split(';')[0] })
        const { text } = await api.transcribe(blob, lang, controller.signal, mode, commands)
        if (!done && text) onText(text)
        finish(text ? null : 'noSpeech')
      } catch { finish('transcriptionFailed') }
    }
    recorder.start()
    timer = setTimeout(stop, commands ? 4500 : 12000)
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
  function recognize(R, locale) {
    let started = false
    function ended(code) {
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
    recognition.interimResults = !commands
    recognition.continuous = false
    recognition.onresult = e => {
      started = true
      const text = Array.from(e.results).filter(r => !commands || r.isFinal).map(r => r[0].transcript).join(' ')
      if (text && !done) onText(text.slice(0, 600))
    }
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
