// Text-to-speech with the browser's built-in speechSynthesis.
// Which voices exist depends on the device and the browser. Some voices, such
// as Edge's Hindi and Kannada ones, run on the internet and can fail. A blind
// student must never be left in silence, so after a failure those voices are
// skipped. Then our backend speaks, if it has a voice for the language (Chrome
// has no Kannada voice at all), or else the app speaks English.

import { api } from './api.js'

let onlineFailed = false
let backendFailed = false
let backendVoices = [] // languages the backend can speak, e.g. ['kn']
let playing = null // the backend's sound that is playing now
let preparing = false
let synthesis = null
let narration = ''
export function narrationText() { return narration }
let newest = 0 // only the newest message may speak

function supported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

function voicesFor(lang) {
  if (!supported()) return []
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(lang) && (v.localService || !onlineFailed))
}

// Is there a voice for this language that has not failed? (The browser loads
// its voices late, so ask each time instead of keeping the answer.)
export function hasVoice(lang) {
  return voicesFor(lang).length > 0 || backendSpeaks(lang)
}

function backendSpeaks(lang) {
  return !backendFailed && backendVoices.includes(lang)
}

export function setBackendVoices(languages) {
  backendVoices = languages
}

// Give the voices that failed another chance, for example when the student picks a language.
export function retryVoices() {
  onlineFailed = false
  backendFailed = false
}

function pickVoice(lang) {
  const list = voicesFor(lang)
  return list.find((v) => v.lang.toLowerCase().endsWith('-in')) || list[0] || null
}

// onEnd (optional) runs when the voice has finished speaking.
// onFail (optional) runs instead when no voice could speak this language.
export function speak(text, lang, { onEnd, onFail, rate = 0.95 } = {}) {
  stopSpeaking()
  narration = text
  const mine = newest
  const voice = pickVoice(lang)
  if (!voice && backendSpeaks(lang)) {
    synthesis = new AbortController()
    preparing = true
    speakFromBackend(text, lang, mine, synthesis.signal, { onEnd, onFail, rate }).finally(() => {
      if (mine === newest) preparing = false
    })
    return
  }
  if (!supported()) {
    onEnd?.()
    return
  }
  const utterance = new SpeechSynthesisUtterance(text)
  if (voice) utterance.voice = voice
  utterance.lang = `${lang}-IN`
  utterance.rate = rate
  if (onEnd) utterance.onend = () => { if (mine === newest) onEnd() }
  utterance.onerror = (event) => {
    // "interrupted" and "canceled" mean a newer message took over.
    if (mine !== newest || event.error === 'interrupted' || event.error === 'canceled') return
    console.warn('Voice error:', event.error)
    if (voice && !voice.localService && !onlineFailed) {
      onlineFailed = true
      if (hasVoice(lang)) {
        speak(text, lang, { onEnd, onFail, rate }) // once more, with another voice
        return
      }
    }
    if (onFail) onFail()
    else onEnd?.()
  }
  window.speechSynthesis.speak(utterance)
}

// Play one sound; the promise ends when the sound does.
function playToEnd(sound, rate, signal) {
  const url = URL.createObjectURL(sound)
  let finish
  return new Promise((resolve, reject) => {
    finish = resolve
    signal.addEventListener('abort', finish, { once: true })
    playing = new Audio(url)
    playing.playbackRate = rate / 0.95
    playing.onended = resolve
    playing.onerror = () => reject(new Error('the sound could not be played'))
    playing.play().catch(reject)
  }).finally(() => {
    signal.removeEventListener('abort', finish)
    URL.revokeObjectURL(url)
  })
}

// Sentence by sentence, so a long message starts quickly: the next sentence
// is made while this one is spoken.
async function speakFromBackend(text, lang, mine, signal, { onEnd, onFail, rate }) {
  const sentences = text.split(/(?<=[.?!।])\s+/).filter((s) => s.trim())
  const make = (i) => {
    const sound = i < sentences.length ? api.speech(sentences[i], lang, signal) : null
    sound?.catch(() => {}) // a failure is handled when we get to that sentence
    return sound
  }
  try {
    let next = make(0)
    for (let i = 0; i < sentences.length; i += 1) {
      const sound = await next
      if (mine !== newest) return // a newer message took over while we waited
      next = make(i + 1)
      await playToEnd(sound, rate, signal)
      if (mine !== newest) return
    }
    onEnd?.()
  } catch (err) {
    if (mine !== newest) return
    console.warn('Voice error:', err.message)
    backendFailed = true
    if (onFail) onFail()
    else onEnd?.()
  }
}

export function stopSpeaking() {
  preparing = false
  newest += 1
  synthesis?.abort()
  synthesis = null
  narration = ''
  playing?.pause()
  playing = null
  if (supported()) window.speechSynthesis.cancel()
}

export function isSpeaking() {
  return Boolean(preparing || (playing && !playing.paused) || (supported() && (window.speechSynthesis.speaking || window.speechSynthesis.pending)))
}
