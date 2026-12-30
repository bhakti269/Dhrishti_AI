// Resolve references on the device. Never repeat a mutation, submit an answer
// or send a second tutor request just to hear the previous reply.
import { describePoint, unitName } from './words.js'

export const followUps = new Set([
  'again', 'previous one', 'next one', 'explain that', 'other one',
  'slower please', 'start over simply',
])

export function resolveFollowUp(action, focus, { practice, inTable, playing }) {
  const kind = focus?.kind
  if (action === 'start over simply') return 'simple introduction'
  if (action === 'other one') {
    if (kind === 'mode') return inTable ? 'sound mode' : 'table mode'
    if (kind === 'contrast') return 'restart graph'
    return null
  }
  if (action === 'previous one' || action === 'next one') {
    const direction = action === 'previous one' ? 'previous' : 'next'
    if (kind === 'reading' || kind === 'comparison' || kind === 'pair' || kind === 'table') return direction
    if (practice) return direction + ' step'
    if (['lesson', 'lessons', 'question'].includes(kind)) return direction + ' lesson'
    if (kind === 'feedback') return direction + ' feedback'
    return null
  }
  if (action === 'explain that') {
    if (kind === 'reading' || kind === 'comparison') return 'explain reading'
    if (kind === 'feedback' || kind === 'question' || kind === 'lesson') return practice ? 'read instructions' : 'hint'
    if (kind === 'contrast') return 'contrast explanation'
    if (kind === 'section') return 'explain section'
    if (kind === 'practice') return 'read instructions'
    if (kind === 'intro') return 'explain reading'
    return ['graph', 'axes', 'mode', 'table'].includes(kind) ? 'simple introduction' : null
  }
  if (action === 'slower please' && (playing || !kind)) return inTable ? 'play' : 'slow speed'
  if (action === 'again' || action === 'slower please') {
    const replay = {
      reading: 'current reading', feedback: 'current feedback', question: 'repeat question',
      graph: 'restart graph', section: 'replay section', table: 'play', axes: 'describe graph',
      lessons: 'list lessons', lesson: 'lesson summary', practice: 'read instructions',
      mode: inTable ? 'play' : 'restart graph', intro: 'simple introduction',
      comparison: 'explain reading', interval: 'explain section', contrast: 'compare',
      answer: 'read answer', help: 'help',
    }
    return replay[kind] ?? (practice ? 'read instructions' : null)
  }
  return null
}

export function simpleIntro(graph, lang, inTable) {
  const axis = a => (a.label[lang] || a.label.en) + ' (' + unitName(a.unit, lang) + ')'
  const x = axis(graph.x_axis), y = axis(graph.y_axis)
  const sample = describePoint(graph.points[0], graph, lang)
  if (lang === 'hi') return `पहले ${x}, फिर ${y}। पहली रीडिंग है ${sample}। ${inTable ? 'हर पंक्ति में यही क्रम है।' : 'ऊँचे सुर का मतलब है दूसरी संख्या बड़ी है।'} अगली रीडिंग के लिए “अगला” कहिए।`
  if (lang === 'kn') return `ಮೊದಲು ${x}, ನಂತರ ${y}. ಮೊದಲ ರೀಡಿಂಗ್ ${sample}. ${inTable ? 'ಪ್ರತಿ ಸಾಲಿನಲ್ಲೂ ಇದೇ ಕ್ರಮ.' : 'ಎತ್ತರದ ಸ್ವರ ಎಂದರೆ ಎರಡನೇ ಸಂಖ್ಯೆ ದೊಡ್ಡದು.'} ಮುಂದಿನ ರೀಡಿಂಗ್ ಕೇಳಲು “ಮುಂದೆ” ಎನ್ನಿ.`
  return `First comes ${x}, then ${y}. The first reading is ${sample}. ${inTable ? 'Every row follows that order.' : 'A higher note means a larger second number.'} Say “next” to hear the next reading.`
}

// Describe only selected evidence, without inferring a speed or grading the learner.
export function explainReading(graph, from, to, lang) {
  const a = graph.points[from], b = graph.points[to]
  const first = describePoint(a, graph, lang)
  const second = describePoint(b, graph, lang)
  const x = graph.x_axis.label[lang] || graph.x_axis.label.en
  const y = graph.y_axis.label[lang] || graph.y_axis.label.en
  const end = b.y === a.y ? 0 : b.y > a.y ? 1 : 2
  if (lang === 'hi') {
    if (from === to) return `पहली रीडिंग ${first}। पहली संख्या ${x} है और दूसरी ${y}।`
    return `पहले ${first}। फिर ${second}। ${y} का अंतिम मान पहले से ${['समान है','बड़ा है','छोटा है'][end]}।`
  }
  if (lang === 'kn') {
    if (from === to) return `ಮೊದಲ ರೀಡಿಂಗ್ ${first}. ಮೊದಲ ಸಂಖ್ಯೆ ${x}, ಎರಡನೆಯದು ${y}.`
    return `ಮೊದಲು ${first}. ನಂತರ ${second}. ${y} ಕೊನೆಯಲ್ಲಿ ಮೊದಲಿಗಿಂತ ${['ಅಷ್ಟೇ ಇದೆ','ಹೆಚ್ಚಿದೆ','ಕಡಿಮೆಯಿದೆ'][end]}.`
  }
  if (from === to) return `The first reading is ${first}. The first number gives ${x}, the second gives ${y}.`
  return `First, ${first}. Then, ${second}. Compare the two values for ${y}. The second is ${['the same as','larger than','smaller than'][end]} the first.`
}
