import { describePoint } from './words.js'
import { explainReading } from './followUp.js'

// Keep only two distinct row references. Repeating a point never replaces
// its partner. Expire each independently, even while other controls are used.
export function recentRows(focus, graph, now = Date.now()) {
  if (!focus || focus.lesson !== graph.id || focus.revision !== graph.revision) return []
  return focus.rows.filter(({ index, expires }) => expires > now && graph.points[index])
}

export function rememberRow(focus, graph, index, now = Date.now()) {
  const rows = recentRows(focus, graph, now).filter(row => row.index !== index)
  rows.push({ index, expires: now + 120000 })
  return { lesson: graph.id, revision: graph.revision, rows: rows.slice(-2) }
}

export function memoryIntent(text) {
  const phrase = text.toLowerCase().replace(/’/g, "'").replace(/[?!.,।]+$/u, '').replace(/\s+/g, ' ').trim()
  if (/^(?:forget (?:those|the|my|these) readings|forget that comparison|रीडिंग भूल जाओ|ರೀಡಿಂಗ್ ಮರೆತುಬಿಡಿ)$/.test(phrase)) return 'forget readings'
  if (/^(?:and|और|ಮತ್ತು) (?:at )?(?:\d+(?:\.\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|शून्य|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|ಸೊನ್ನೆ|ಒಂದು|ಎರಡು|ಮೂರು|ನಾಲ್ಕು|ಐದು|ಆರು|ಏಳು|ಎಂಟು|ಒಂಬತ್ತು|ಹತ್ತು)(?: (?:minutes?|seconds?|hours?|मिनट|ನಿಮಿಷ))?$/u.test(phrase)) return 'another reading'
  if (/^(?:repeat|read|what was) (?:the )?(?:earlier|first of (?:those|the) two)(?: one| reading)?$/.test(phrase)) return 'earlier reading'
  if (/^(?:repeat|read|what was) (?:the )?(?:later|second of (?:those|the) two)(?: one| reading)?$/.test(phrase)) return 'later reading'
  const compare = /^(?:can you |please )?(?:compare|repeat|read|explain) (?:them|those|these|both|the last two|those two|these two)(?: readings| points| values)?(?: again)?$/
  const relation = /^(?:why |how )?(?:are|were) (?:they|both|these|those|those two|these two|both readings|the two readings) (?:the same|same|equal|different|flat)$/
  const difference = /^(?:(?:what's|what is) the difference between (?:them|those|the two)|what (?:changed|happened) between (?:them|those two)|why is it flat|why do they match)$/
  const translated = /^(?:दोनों (?:समान|बराबर|अलग|एक जैसे) क्यों हैं|दोनों की तुलना करो|ಎರಡೂ ಏಕೆ ಒಂದೇ|ಎರಡನ್ನೂ ಹೋಲಿಸಿ)$/u
  if ([compare, relation, difference, translated].some(pattern => pattern.test(phrase))) return 'compare readings'
  if (/^(?:why|how come|why is that|what does that tell us)$/.test(phrase)) return 'why'
  return null
}

export function comparisonReply(graph, rows, lang) {
  if (rows.length !== 2) {
    if (lang === 'hi') return 'तुलना के लिए दो अलग रीडिंग चाहिए। एक रीडिंग पूछें, फिर “अगली रीडिंग” कहें।'
    if (lang === 'kn') return 'ಹೋಲಿಸಲು ಎರಡು ಬೇರೆ ರೀಡಿಂಗ್ ಬೇಕು. ಒಂದು ರೀಡಿಂಗ್ ಕೇಳಿ, ನಂತರ “ಮುಂದೆ” ಎನ್ನಿ.'
    return 'I need two different readings to compare. Ask for a reading, then say “next reading”.'
  }
  const [first, second] = rows.map(row => row.index)
  const [left, right] = [first, second].sort((a, b) => a - b)
  const points = graph.points.slice(left, right + 1)
  const a = points[0], b = points.at(-1)
  const changed = points.find(point => point.y !== a.y)
  const evidence = explainReading(graph, first, second, lang)
  if (a.y === b.y && changed) {
    const middle = describePoint(changed, graph, lang)
    if (lang === 'hi') return evidence + ' लेकिन बीच में ' + middle + ' है। पूरा हिस्सा सपाट नहीं है।'
    if (lang === 'kn') return evidence + ' ಆದರೆ ಮಧ್ಯದಲ್ಲಿ ' + middle + ' ಇದೆ. ಇಡೀ ಭಾಗ ಸಮತಟ್ಟಾಗಿಲ್ಲ.'
    return evidence + ' But in between, there is a reading of ' + middle + '. The whole interval is not flat.'
  }
  const x = graph.x_axis.label[lang] || graph.x_axis.label.en
  const y = graph.y_axis.label[lang] || graph.y_axis.label.en
  if (!changed) {
    if (lang === 'hi') return evidence + ` यहाँ ${x} बदलता है लेकिन ${y} नहीं। इसलिए रेखा सपाट है। इससे आपको क्या पता चलता है?`
    if (lang === 'kn') return evidence + ` ಇಲ್ಲಿ ${x} ಬದಲಾಗುತ್ತದೆ ಆದರೆ ${y} ಬದಲಾಗುವುದಿಲ್ಲ. ಆದ್ದರಿಂದ ರೇಖೆ ಸಮತಟ್ಟಾಗಿದೆ. ಇದರಿಂದ ಏನು ತಿಳಿಯುತ್ತದೆ?`
    const prompt = graph.x_axis.label.en.toLowerCase() === 'time' && graph.y_axis.label.en.toLowerCase() === 'distance'
      ? 'If time passed but the distance stayed the same, what could the object have been doing?'
      : 'How would you describe that pattern in your own words?'
    return evidence + ` ${x} changes, but every recorded value for ${y} stays the same. That makes this part of the graph flat. ${prompt}`
  }
  if (lang === 'hi') return evidence + ' बाएँ से दाएँ देखिए। किस रीडिंग का मान ज़्यादा है?'
  if (lang === 'kn') return evidence + ' ಎಡದಿಂದ ಬಲಕ್ಕೆ ನೋಡಿ. ಯಾವ ರೀಡಿಂಗ್ ದೊಡ್ಡದು?'
  return evidence + ' Moving from left to right, which endpoint is higher?'
}
