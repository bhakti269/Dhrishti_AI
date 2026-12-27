// A dedicated, local-only practice graph; never published or submitted to the tutor.
export const PRACTICE_GRAPH = {
  id: 'local-practice',
  title: { en: 'Practice graph', hi: 'अभ्यास ग्राफ़', kn: 'ಅಭ್ಯಾಸ ಗ್ರಾಫ್' },
  question: { en: 'Explore the readings at your own pace.', hi: 'अपनी गति से रीडिंग देखें और सुनें।', kn: 'ನಿಮ್ಮ ಅನುಕೂಲಕ್ಕೆ ತಕ್ಕಂತೆ ರೀಡಿಂಗ್‌ಗಳನ್ನು ಅನ್ವೇಷಿಸಿ.' },
  x_axis: { label: { en: 'Time', hi: 'समय', kn: 'ಸಮಯ' }, unit: 'seconds', min: 0, max: 6, tick_step: 1 },
  y_axis: { label: { en: 'Distance', hi: 'दूरी', kn: 'ದೂರ' }, unit: 'm', min: 0, max: 6, tick_step: 1 },
  points: [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 4, y: 2 }, { x: 6, y: 6 }],
  status: 'PRACTICE',
}

export const PRACTICE_STEPS = ['info', 'play', 'step', 'ready']
const PREF_KEY = 'drishti.practice.v1.seen'
const PLAYER_PREF_KEY = 'drishti.player.v1'
const LANG_PREF_KEY = 'drishti.language.v1'
const DEFAULT_PREFERENCES = { appVoice: true, tableMode: false, slow: false }

export function newPractice() {
  return { step: 0, tried: false }
}

// Only real actions on the active step qualify; this is not an assessment.
export function recordPracticeAction(session, action) {
  if (!session || session.tried || PRACTICE_STEPS[session.step] !== action) return session
  return { ...session, tried: true }
}

export function nextPractice(session) {
  if (!session || !session.tried || session.step >= PRACTICE_STEPS.length - 1) return session
  return { step: session.step + 1, tried: false }
}

export function previousPractice(session) {
  if (!session || session.step === 0) return session
  return { step: session.step - 1, tried: false }
}

// The only persisted onboarding state is a device-local preference. Private
// mode, blocked storage and disabled cookies must not block the student.
export function practiceSeen(storage) {
  try {
    return (storage ?? globalThis.localStorage).getItem(PREF_KEY) === 'yes'
  } catch {
    return false
  }
}

export function rememberPractice(storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(PREF_KEY, 'yes')
  } catch {
    // The current page still remembers the preference in React state.
  }
}

// Remember access settings, not the selected lesson, answers, or guide progress.
export function loadPlayerPreferences(storage) {
  try {
    const saved = JSON.parse((storage ?? globalThis.localStorage).getItem(PLAYER_PREF_KEY))
    return Object.fromEntries(Object.entries(DEFAULT_PREFERENCES).map(([key, value]) => [
      key, typeof saved?.[key] === 'boolean' ? saved[key] : value,
    ]))
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
}

export function savePlayerPreferences(preferences, storage) {
  try {
    const safe = Object.fromEntries(Object.entries(DEFAULT_PREFERENCES).map(([key, value]) => [
      key, typeof preferences[key] === 'boolean' ? preferences[key] : value,
    ]))
    const target = storage ?? globalThis.localStorage
    target.setItem(PLAYER_PREF_KEY, JSON.stringify(safe))
  } catch {
    // An unavailable preference store must never block the player.
  }
}

export function loadPreferredLanguage(storage) {
  try {
    const saved = (storage ?? globalThis.localStorage).getItem(LANG_PREF_KEY)
    return ['en', 'hi', 'kn'].includes(saved) ? saved : 'en'
  } catch {
    return 'en'
  }
}

export function savePreferredLanguage(lang, storage) {
  if (!['en', 'hi', 'kn'].includes(lang)) return
  try {
    const target = storage ?? globalThis.localStorage
    target.setItem(LANG_PREF_KEY, lang)
  } catch {
    // Language remains available for this page even without persistence.
  }
}

export const PRACTICE_WORDS = {
  en: {
    title: 'New to Drishti AI?',
    intro: 'Learn the graph controls with a short practice graph. This is not timed or graded.',
    start: 'Start guided practice',
    skip: 'Skip for now',
    again: 'Practice the controls',
    heading: 'Guided practice',
    progress: (step, total) => `Step ${step} of ${total}`,
    read: 'Read instructions aloud',
    focus: 'Go to graph player',
    returnToGuide: 'Return to practice instructions',
    playerLabel: 'Practice graph player. Space plays or reads. Arrow keys move between readings. Escape returns to practice instructions.',
    audioFallback: 'Sound is unavailable. Table mode is now on; try reading the table.',
    back: 'Previous step',
    next: 'Continue',
    exit: 'Exit practice',
    finish: 'Choose a lesson',
    tried: 'You tried this control. Continue when you are ready.',
    pending: 'Try the control below before continuing.',
    done: 'Practice finished. Choose a lesson when you are ready.',
    exited: 'Practice closed. Your selected lesson is ready.',
    local: 'Practice only — no answers, tutor requests or pilot attempts are recorded.',
    shortcutHelp: 'Shortcuts work when the graph player has focus. You can always use Tab to reach the buttons.',
    steps: [
      { title: 'Get to know the graph', instruction: 'Use Graph info or I to read the title, axes and units. A higher pitch represents a higher distance reading, not a faster speed.' },
      { title: 'Explore the graph', instruction: 'Use Play or Space to hear the graph from start to end. Press it again to pause. With headphones, the sound goes from your left ear to your right ear. That shows time passing, not something moving. If you prefer text, turn on Table mode and read the table instead.' },
      { title: 'Read individual values', instruction: 'Use the Next reading and Previous reading buttons or the arrow keys to move between exact time and distance readings.' },
      { title: 'Make the player work for you', instruction: 'Use Slow speed for more listening time, Table mode for readings without tones, and turn App voice off if you prefer your screen reader. In a lesson, A moves to the answer box and H asks for a hint.' },
    ],
  },
  hi: {
    title: 'क्या आप पहली बार दृष्टि एआई का उपयोग कर रहे हैं?',
    intro: 'एक छोटे अभ्यास ग्राफ़ से नियंत्रण सीखें। इसमें समय या अंक नहीं गिने जाते।',
    start: 'निर्देशित अभ्यास शुरू करें',
    skip: 'अभी छोड़ें',
    again: 'नियंत्रणों का अभ्यास करें',
    heading: 'निर्देशित अभ्यास',
    progress: (step, total) => `${total} में से चरण ${step}`,
    read: 'निर्देश सुनें',
    focus: 'ग्राफ़ प्लेयर पर जाएँ',
    returnToGuide: 'अभ्यास निर्देशों पर लौटें',
    playerLabel: 'अभ्यास ग्राफ़ प्लेयर। Space से चलाएँ या पढ़ें। तीर कुंजियों से रीडिंग बदलें। Escape से निर्देशों पर लौटें।',
    audioFallback: 'ध्वनि उपलब्ध नहीं है। तालिका मोड चालू है; तालिका पढ़ें।',
    back: 'पिछला चरण',
    next: 'आगे बढ़ें',
    exit: 'अभ्यास से बाहर जाएँ',
    finish: 'पाठ चुनें',
    tried: 'आपने यह नियंत्रण आज़माया। तैयार होने पर आगे बढ़ें।',
    pending: 'आगे बढ़ने से पहले इस नियंत्रण को आज़माएँ।',
    done: 'अभ्यास पूरा हुआ। तैयार होने पर पाठ चुनें।',
    exited: 'अभ्यास बंद हुआ। चुना गया पाठ तैयार है।',
    local: 'केवल अभ्यास — उत्तर, सहायक के अनुरोध या अध्ययन प्रयास दर्ज नहीं होते।',
    shortcutHelp: 'ग्राफ़ प्लेयर पर फ़ोकस होने पर शॉर्टकट काम करते हैं। बटनों तक जाने के लिए Tab दबा सकते हैं।',
    steps: [
      { title: 'ग्राफ़ को जानें', instruction: 'ग्राफ़ जानकारी या I से शीर्षक, अक्ष और इकाइयाँ सुनें। ऊँचा सुर अधिक दूरी बताता है, अधिक चाल नहीं।' },
      { title: 'ग्राफ़ को सुनें', instruction: 'चलाएँ या Space से ग्राफ़ शुरू से अंत तक सुनें। रोकने के लिए फिर दबाएँ। हेडफ़ोन में आवाज़ बाएँ कान से दाएँ कान की ओर जाती है। यह समय का बीतना बताती है, किसी चीज़ का चलना नहीं। यदि लिखित रीडिंग पसंद हैं, तालिका मोड चालू करके रीडिंग पढ़ें।' },
      { title: 'अलग-अलग रीडिंग पढ़ें', instruction: 'अगली और पिछली रीडिंग के बटन या तीर वाली कुंजियों से समय और दूरी की सही रीडिंग पर जाएँ।' },
      { title: 'अपनी पसंद के अनुसार प्लेयर बदलें', instruction: 'अधिक समय के लिए धीमी गति चुनें, बिना सुर के रीडिंग के लिए तालिका मोड चुनें। स्क्रीन रीडर के लिए ऐप की आवाज़ बंद करें। पाठ में A से उत्तर बॉक्स में जाएँ और H से संकेत माँगें।' },
    ],
  },
  kn: {
    title: 'ದೃಷ್ಟಿ ಎಐ ಬಳಸುವುದು ಇದೇ ಮೊದಲ ಬಾರಿಯೇ?',
    intro: 'ಚಿಕ್ಕ ಅಭ್ಯಾಸ ಗ್ರಾಫ್ ಮೂಲಕ ನಿಯಂತ್ರಣಗಳನ್ನು ಕಲಿಯಿರಿ. ಇದಕ್ಕೆ ಸಮಯ ಅಥವಾ ಅಂಕಗಳನ್ನು ಲೆಕ್ಕಿಸುವುದಿಲ್ಲ.',
    start: 'ಮಾರ್ಗದರ್ಶಿತ ಅಭ್ಯಾಸ ಆರಂಭಿಸಿ',
    skip: 'ಈಗ ಬೇಡ',
    again: 'ನಿಯಂತ್ರಣಗಳ ಅಭ್ಯಾಸ ಮಾಡಿ',
    heading: 'ಮಾರ್ಗದರ್ಶಿತ ಅಭ್ಯಾಸ',
    progress: (step, total) => `${total} ರಲ್ಲಿ ಹಂತ ${step}`,
    read: 'ಸೂಚನೆಗಳನ್ನು ಕೇಳಿ',
    focus: 'ಗ್ರಾಫ್ ಪ್ಲೇಯರ್‌ಗೆ ಹೋಗಿ',
    returnToGuide: 'ಅಭ್ಯಾಸ ಸೂಚನೆಗಳಿಗೆ ಹಿಂತಿರುಗಿ',
    playerLabel: 'ಅಭ್ಯಾಸ ಗ್ರಾಫ್ ಪ್ಲೇಯರ್. Space ಒತ್ತಿ ಪ್ಲೇ ಮಾಡಿ ಅಥವಾ ಓದಿ. ಬಾಣದ ಕೀಗಳಿಂದ ರೀಡಿಂಗ್ ಬದಲಿಸಿ. Escape ಒತ್ತಿ ಸೂಚನೆಗಳಿಗೆ ಹಿಂತಿರುಗಿ.',
    audioFallback: 'ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಟೇಬಲ್ ಮೋಡ್ ಆನ್ ಆಗಿದೆ; ಟೇಬಲ್ ಓದಿ ನೋಡಿ.',
    back: 'ಹಿಂದಿನ ಹಂತ',
    next: 'ಮುಂದುವರಿಸಿ',
    exit: 'ಅಭ್ಯಾಸದಿಂದ ಹೊರಬನ್ನಿ',
    finish: 'ಪಾಠ ಆಯ್ಕೆಮಾಡಿ',
    tried: 'ಈ ನಿಯಂತ್ರಣವನ್ನು ಬಳಸಿದ್ದೀರಿ. ಸಿದ್ಧವಾದಾಗ ಮುಂದುವರಿಸಿ.',
    pending: 'ಮುಂದುವರಿಸುವ ಮೊದಲು ಈ ನಿಯಂತ್ರಣವನ್ನು ಬಳಸಿ ನೋಡಿ.',
    done: 'ಅಭ್ಯಾಸ ಮುಗಿಯಿತು. ಸಿದ್ಧವಾದಾಗ ಪಾಠವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    exited: 'ಅಭ್ಯಾಸ ಮುಚ್ಚಲಾಗಿದೆ. ಆಯ್ಕೆಮಾಡಿದ ಪಾಠ ಸಿದ್ಧವಾಗಿದೆ.',
    local: 'ಅಭ್ಯಾಸ ಮಾತ್ರ — ಉತ್ತರಗಳು, ಸಹಾಯಕನ ವಿನಂತಿಗಳು ಅಥವಾ ಅಧ್ಯಯನ ಪ್ರಯತ್ನಗಳು ದಾಖಲಾಗುವುದಿಲ್ಲ.',
    shortcutHelp: 'ಗ್ರಾಫ್ ಪ್ಲೇಯರ್ ಮೇಲೆ ಫೋಕಸ್ ಇದ್ದಾಗ ಶಾರ್ಟ್‌ಕಟ್‌ಗಳು ಕೆಲಸ ಮಾಡುತ್ತವೆ. ಬಟನ್‌ಗಳಿಗೆ ಹೋಗಲು Tab ಬಳಸಬಹುದು.',
    steps: [
      { title: 'ಗ್ರಾಫ್ ಪರಿಚಯ', instruction: 'ಗ್ರಾಫ್ ಮಾಹಿತಿ ಅಥವಾ I ಬಳಸಿ ಶೀರ್ಷಿಕೆ, ಅಕ್ಷಗಳು ಮತ್ತು ಏಕಮಾನಗಳನ್ನು ಕೇಳಿ. ಎತ್ತರದ ಸ್ವರವು ಹೆಚ್ಚಿನ ದೂರವನ್ನು ಸೂಚಿಸುತ್ತದೆ, ಹೆಚ್ಚಿನ ವೇಗವನ್ನಲ್ಲ.' },
      { title: 'ಗ್ರಾಫ್ ಅನ್ವೇಷಿಸಿ', instruction: 'ಪ್ಲೇ ಅಥವಾ Space ಬಳಸಿ ಗ್ರಾಫ್ ಅನ್ನು ಆರಂಭದಿಂದ ಕೊನೆಯವರೆಗೆ ಕೇಳಿ. ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಲ್ಲಿಸಲು ಮತ್ತೆ ಒತ್ತಿ. ಹೆಡ್‌ಫೋನ್‌ನಲ್ಲಿ ಧ್ವನಿ ಎಡ ಕಿವಿಯಿಂದ ಬಲ ಕಿವಿಗೆ ಸಾಗುತ್ತದೆ. ಇದು ಸಮಯ ಕಳೆಯುವುದನ್ನು ತೋರಿಸುತ್ತದೆ, ಯಾವುದೋ ಚಲಿಸುವುದನ್ನಲ್ಲ. ಪಠ್ಯ ಬೇಕಾದರೆ ಟೇಬಲ್ ಮೋಡ್ ಆನ್ ಮಾಡಿ ರೀಡಿಂಗ್‌ಗಳನ್ನು ಓದಿ.' },
      { title: 'ಪ್ರತ್ಯೇಕ ರೀಡಿಂಗ್‌ಗಳನ್ನು ಓದಿ', instruction: 'ಮುಂದಿನ ಹಾಗೂ ಹಿಂದಿನ ರೀಡಿಂಗ್ ಬಟನ್‌ಗಳನ್ನು ಅಥವಾ ಬಾಣದ ಕೀಗಳನ್ನು ಬಳಸಿ ಸಮಯ ಮತ್ತು ದೂರದ ನಿಖರ ರೀಡಿಂಗ್‌ಗಳ ನಡುವೆ ಚಲಿಸಿ.' },
      { title: 'ಪ್ಲೇಯರ್ ಅನ್ನು ನಿಮ್ಮ ಅನುಕೂಲಕ್ಕೆ ಬದಲಿಸಿ', instruction: 'ಹೆಚ್ಚು ಕೇಳುವ ಸಮಯಕ್ಕಾಗಿ ನಿಧಾನ ವೇಗ, ಸ್ವರವಿಲ್ಲದ ರೀಡಿಂಗ್‌ಗಳಿಗಾಗಿ ಟೇಬಲ್ ಮೋಡ್ ಬಳಸಿ. ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಬಳಸಿದರೆ ಆ್ಯಪ್ ಧ್ವನಿ ಆಫ್ ಮಾಡಿ. ಪಾಠದಲ್ಲಿ A ಒತ್ತಿ ಉತ್ತರದ ಬಾಕ್ಸ್‌ಗೆ ಹೋಗಿ ಮತ್ತು H ಒತ್ತಿ ಸುಳಿವು ಕೇಳಿ.' },
    ],
  },
}
