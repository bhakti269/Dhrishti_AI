// Voice typing with the browser's built-in speech recognition.
// Chrome and Edge send the audio to Google or Microsoft to turn it into text,
// so the app says so on screen, and typing always works instead.
// The text is put in the answer box for the student to check and correct
// before it is sent: a misheard word never reaches the tutor.

function Recognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

export function canListen() {
  return Recognition() !== null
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

// Start listening. Calls onText(text) as words come in, then onEnd(errorKey),
// where errorKey is null when all went well. Returns a function that stops.
export function listen(lang, { onText, onEnd }) {
  const R = Recognition()
  if (!R) {
    onEnd('listenFailed')
    return () => {}
  }
  const recognition = new R()
  recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
  recognition.interimResults = true
  recognition.continuous = false
  recognition.maxAlternatives = 1

  let error = null
  recognition.onresult = (event) => {
    const text = Array.from(event.results)
      .map((result) => result[0].transcript)
      .join('')
    onText(text)
  }
  recognition.onerror = (event) => {
    error = errorKeyFor(event.error)
    // The raw code helps when someone reports a problem.
    if (error) console.warn('Voice typing error:', event.error)
  }
  recognition.onend = () => onEnd(error)
  try {
    recognition.start()
  } catch {
    onEnd('listenFailed')
  }
  return () => recognition.stop()
}
