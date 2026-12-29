import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { describeEvent, formatSeconds } from './pilot.js'
import { formToEdit, recordToForm } from './review.js'
import { TEACHER, graphTitle, teacherMessage } from './teacherWords.js'

const LETTERS = { hi: /[\u0900-\u097f]/, kn: /[\u0c80-\u0cff]/ }

// The keys of an object and of the objects inside it: "status.LOCKED", ...
function keysOf(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? keysOf(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('the teacher page in three languages', () => {
  it.each(['hi', 'kn'])('has every text in %s', (lang) => {
    const skip = (key) => key.startsWith('eventDetails.') // English needs none
    expect(keysOf(TEACHER[lang]).filter((k) => !skip(k))).toEqual(keysOf(TEACHER.en).filter((k) => !skip(k)))
  })

  it('has every text the teacher pages use', () => {
    for (const page of ['TeacherPage', 'ReviewScreen', 'ResultsPage']) {
      const source = readFileSync(new URL(`../components/${page}.jsx`, import.meta.url), 'utf8')
      const used = [...source.matchAll(/\bt\.(\w+)/g)].map((m) => m[1])
      expect(used.length).toBeGreaterThan(10)
      expect(used.filter((key) => !(key in TEACHER.en))).toEqual([])
    }
  })

  // English written straight into a page never changes with the language.
  it('keeps all its text in this file, not in the pages', () => {
    for (const page of ['TeacherPage', 'ReviewScreen', 'ResultsPage']) {
      const source = readFileSync(new URL(`../components/${page}.jsx`, import.meta.url), 'utf8')
      const code = source.replace(/^import .*$|^\s*\/\/.*$|\s\/\/ .*$|\{\/\*[^]*?\*\/\}/gm, '')
      // Two words like "Read by", but not a component such as <Upload health
      expect(code.match(/(?<![\w<])[A-Z][a-z]+ [a-z]+.*/g) ?? [], page).toEqual([])
    }
  })

  it('shows the title in the chosen language when there is one', () => {
    const record = { table: { title: 'A cyclist' }, hindi: { title: 'साइकिल सवार' }, kannada: { title: 'ಸೈಕಲ್ ಸವಾರ' } }
    expect(graphTitle(record, 'kn')).toBe('ಸೈಕಲ್ ಸವಾರ')
    expect(graphTitle({ ...record, kannada: { title: '' } }, 'kn')).toBe('A cyclist')
    expect(graphTitle(record, 'hi')).toBe('साइकिल सवार')
    expect(graphTitle(record, 'en')).toBe('A cyclist')
    expect(graphTitle({ ...record, hindi: { title: '' } }, 'hi')).toBe('A cyclist')
    expect(graphTitle({ table: null }, 'hi')).toBe('बिना शीर्षक का ग्राफ़')
  })
})

describe('messages from the backend', () => {
  it('keeps the numbers when it translates a warning', () => {
    expect(teacherMessage('y = 99.39 is not on a grid line (nearest: 100). Please check it.', 'hi')).toBe(
      'y = 99.39 किसी ग्रिड रेखा पर नहीं है (सबसे पास: 100)। कृपया इसे जाँचें।',
    )
    expect(teacherMessage('Reading 3: y = -2.5 is outside the y axis (0 to 4).', 'hi')).toBe(
      'रीडिंग 3: y = -2.5 खड़ी अक्ष (y) की सीमा (0 से 4) के बाहर है।',
    )
    expect(teacherMessage('Reading 2: x = 1.2e+06 is outside the x axis (0 to 1e+06).', 'hi')).toContain('1.2e+06')
  })

  it('translates each message when several are joined', () => {
    expect(teacherMessage('The graph has no title. Reading 2: x is not a number.', 'kn')).toBe(
      'ಗ್ರಾಫ್‌ಗೆ ಶೀರ್ಷಿಕೆ ಇಲ್ಲ. ರೀಡಿಂಗ್ 2: x ಸಂಖ್ಯೆಯಲ್ಲ.',
    )
    expect(teacherMessage('The graph has no title. Reading 2: x is not a number.', 'hi')).toBe(
      'ग्राफ़ का शीर्षक नहीं है। रीडिंग 2: x संख्या नहीं है।',
    )
  })

  it('leaves English alone, and never hides a message it does not know', () => {
    expect(teacherMessage('The file is empty.', 'en')).toBe('The file is empty.')
    expect(teacherMessage('Something new happened.', 'hi')).toBe('Something new happened.')
    expect(teacherMessage('', 'hi')).toBe('')
  })

  it('knows every form error', () => {
    const { errors } = formToEdit(recordToForm({ question: '', table: null }))
    expect(errors.length).toBeGreaterThan(8)
    for (const lang of ['hi', 'kn'])
      for (const error of errors) expect(teacherMessage(error, lang)).not.toMatch(/not a number/)
  })

  // Reads the backend's own source, so a new or reworded message there fails
  // this test until its Hindi and Kannada are added.
  it.each(['hi', 'kn'])('knows every message written in the backend, in %s', (lang) => {
    const read = (file) => readFileSync(new URL(`../../../backend/app/${file}`, import.meta.url), 'utf8')
    const strings = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1])
    const messages = [
      ...strings(read('validation.py'), /problems\.append\(f?"([^"]+)"\)/g),
      ...strings(read('validation.py'), /message=f"([^"]+Please check it\.)"/g),
      ...strings(read('main.py'), /detail=f?"([^"]{2,})"/g),
      ...strings(read('main.py'), /(?:return \[|blockers\.append\()"([^"]+)"/g),
      ...strings(read('main.py'), /"error": "([^"]+)"/g),
      ...strings(read('images.py'), /ImageError\("([^"]+)"\)/g),
      ...strings(read('extractors.py'), /(?:last_error = |ExtractionError\()f?"([^"]+)"/g),
      ...strings(read('pilot.py'), /target: str = "([^"]+)"/g),
    ]
    expect(messages.length).toBeGreaterThan(35)
    const missing = messages
      .map((m) => m.replace(/\{(name|axis_name)\}/g, 'x').replace(/\{[^}]*\}/g, '1'))
      .filter((m) => !LETTERS[lang].test(teacherMessage(m, lang)))
    expect(missing).toEqual([])
  })
})

describe('the pilot log in Hindi and Kannada', () => {
  it('works in Kannada', () => {
    expect(describeEvent({ kind: 'speed', detail: 'slow' }, 'kn')).toBe('ವೇಗ: ನಿಧಾನ')
    expect(describeEvent({ kind: 'answer', detail: 'slow' }, 'kn')).toBe('ಉತ್ತರ: slow')
    expect(formatSeconds(83.4, 'kn')).toBe('1 ನಿಮಿಷ 23 ಸೆಕೆಂಡ್')
  })

  it('translates controls but never what the learner said', () => {
    expect(describeEvent({ kind: 'speed', detail: 'slow' }, 'hi')).toBe('गति: धीमी')
    expect(describeEvent({ kind: 'step', detail: '2' }, 'hi')).toBe('इस रीडिंग पर गए: 3')
    expect(describeEvent({ kind: 'answer', detail: 'slow' }, 'hi')).toBe('उत्तर: slow')
    const detail = JSON.stringify({ verdict: 'correct', level: 1, reply: 'Well done.' })
    expect(describeEvent({ kind: 'tutor', detail }, 'hi')).toBe('असिस्टेंट (इस्तेमाल किए संकेत 1, असिस्टेंट: सही): Well done.')
    expect(formatSeconds(83.4, 'hi')).toBe('1 मिनट 23 सेकंड')
  })
})

it.each(['hi', 'kn'])('explains grid adjustments in %s with both values', lang => {
  const message = teacherMessage('Grid adjustment for y from 1.2 to 1.125. Verify on the photo.', lang)
  expect(message).toMatch(LETTERS[lang])
  expect(message).toMatch(/1\.2.*1\.125/)
})
