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
const ERRORS = {
  'not-allowed': 'micBlocked',
  'service-not-allowed': 'micBlocked',
  'audio-capture': 'micBlocked',
  'no-speech': 'noSpeech',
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
    if (event.error !== 'aborted') error = ERRORS[event.error] ?? 'listenFailed'
  }
  recognition.onend = () => onEnd(error)
  try {
    recognition.start()
  } catch {
    onEnd('listenFailed')
  }
  return () => recognition.stop()
}
