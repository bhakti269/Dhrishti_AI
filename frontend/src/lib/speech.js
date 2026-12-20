// Text-to-speech with the browser's built-in speechSynthesis.
// Which voices exist depends on the device: we check for a Hindi voice
// and the app falls back to English when there is none.

function supported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

function voices() {
  return supported() ? window.speechSynthesis.getVoices() : []
}

export function hasVoice(lang) {
  return voices().some((v) => v.lang.toLowerCase().startsWith(lang))
}

// Voices load after the page; call back when the list changes.
export function onVoicesChanged(callback) {
  if (!supported()) return () => {}
  window.speechSynthesis.addEventListener('voiceschanged', callback)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', callback)
}

function pickVoice(lang) {
  const list = voices().filter((v) => v.lang.toLowerCase().startsWith(lang))
  const indian = list.find((v) => v.lang.toLowerCase().endsWith('-in'))
  return indian || list[0] || null
}

// onEnd (optional) runs when the voice has finished speaking.
export function speak(text, lang, onEnd) {
  if (!supported()) {
    onEnd?.()
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  const voice = pickVoice(lang)
  if (voice) utterance.voice = voice
  utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
  utterance.rate = 0.95
  if (onEnd) utterance.onend = onEnd
  window.speechSynthesis.speak(utterance)
}

export function stopSpeaking() {
  if (supported()) window.speechSynthesis.cancel()
}
