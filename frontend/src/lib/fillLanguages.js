// Fills the languages the teacher did not type, from the one they did.
// First the texts already in the lesson library, then the translator built into
// Chrome, which runs on the teacher's computer: no key, and nothing is sent away.
// The teacher still checks the words before saving and locking.
import lessons from '../../../shared/motion-lessons.json'

const CODES = ['en', 'hi', 'kn']
const FIELDS = [
  { key: 'title', max: 200 },
  { key: 'question', max: 500 },
  { key: 'x', max: 100 },
  { key: 'y', max: 100 },
]
const isAxis = (key) => key === 'x' || key === 'y'
const end = (code) => (code === 'en' ? '' : `_${code}`)

const PHRASES = [
  ...lessons.flatMap((g) => [g.title, g.question, g.x_axis.label, g.y_axis.label]),
  // The sample graph in backend/samples
  {
    en: 'Distance-time graph of a bus',
    hi: 'बस का दूरी-समय ग्राफ़',
    kn: 'ಬಸ್‌ನ ದೂರ-ಸಮಯ ಗ್ರಾಫ್',
  },
  {
    en: 'When did the bus stop, and how do you know?',
    hi: 'बस कब रुकी, और आपको कैसे पता चला?',
    kn: 'ಬಸ್ ಯಾವಾಗ ನಿಂತಿತು, ಮತ್ತು ಅದು ನಿಮಗೆ ಹೇಗೆ ತಿಳಿಯಿತು?',
  },
]
const plain = (text) => text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')

export function textOf(form, key, code) {
  return isAxis(key) ? form[key][`label${end(code)}`] : form[`${key}${end(code)}`]
}

function withText(form, key, code, text) {
  return isAxis(key)
    ? { ...form, [key]: { ...form[key], [`label${end(code)}`]: text } }
    : { ...form, [`${key}${end(code)}`]: text }
}

// `auto` remembers what this app filled in: { 'title_hi': { from, source, text } }.
// Once the teacher changes such a text it is theirs, and is never replaced.
export function isAuto(form, auto, key, code) {
  const text = textOf(form, key, code)
  return text !== '' && auto[`${key}_${code}`]?.text === text
}

export function hasAuto(form, auto, code) {
  return FIELDS.some(({ key }) => isAuto(form, auto, key, code))
}

// What is missing, or was filled from a text that has changed since.
export function fillJobs(form, auto, prefer) {
  const jobs = []
  for (const { key, max } of FIELDS) {
    const from = [prefer, ...CODES].find((c) => textOf(form, key, c).trim() && !isAuto(form, auto, key, c))
    if (!from) continue
    const source = textOf(form, key, from).trim()
    for (const to of CODES) {
      if (to === from) continue
      const before = textOf(form, key, to)
      const old = auto[`${key}_${to}`]
      const outdated = isAuto(form, auto, key, to) && old.from === from && old.source !== source
      if (!before.trim() || outdated) jobs.push({ key, max, from, to, source, before })
    }
  }
  return jobs
}

// Puts finished translations in, except where the teacher typed in the meantime.
export function applyFills(form, auto, done) {
  let nextForm = form
  let nextAuto = auto
  for (const { key, from, to, source, before, text } of done) {
    if (textOf(nextForm, key, to) !== before || textOf(nextForm, key, from).trim() !== source) continue
    nextForm = withText(nextForm, key, to, text)
    nextAuto = { ...nextAuto, [`${key}_${to}`]: { from, source, text } }
  }
  return { form: nextForm, auto: nextAuto }
}

const translators = new Map()
const answers = new Map()

// Remembers what worked; a failure is forgotten, so the next try starts again.
function remember(map, key, make) {
  if (!map.has(key)) {
    const promise = make()
    map.set(key, promise)
    promise.catch(() => map.delete(key))
  }
  return map.get(key)
}

// Chrome gets a language pack the first time. It only does so right after a
// click or a key press, so create() must be called without waiting first.
async function openTranslator(from, to, onDownload) {
  if (!globalThis.Translator) throw new Error('This browser has no translator.')
  return globalThis.Translator.create({
    sourceLanguage: from,
    targetLanguage: to,
    monitor: (m) => m.addEventListener('downloadprogress', (e) => e.loaded < 1 && onDownload?.()),
  })
}

export function translate(source, from, to, onDownload) {
  const known = PHRASES.find((p) => plain(p[from]) === plain(source))
  if (known) return Promise.resolve(known[to])
  return remember(answers, `${from}>${to}:${source}`, async () => {
    const pair = `${from}>${to}`
    const open = () => remember(translators, pair, () => openTranslator(from, to, onDownload))
    const first = open()
    const translator = await first
    try {
      return (await translator.translate(source)).trim()
    } catch {
      // An open translator stops working once Chrome installs another language
      // pack. A new one works, so try once more.
      if (translators.get(pair) === first) translators.delete(pair)
      return (await (await open()).translate(source)).trim()
    }
  })
}

// Runs the jobs. Returns the finished ones, and how many could not be done.
// An old translation of a changed text is emptied when no new one can be made:
// showing English is better than showing a different question.
export async function runJobs(jobs, onDownload) {
  const results = await Promise.all(
    jobs.map(async (job) => {
      const text = await translate(job.source, job.from, job.to, onDownload).catch(() => '')
      return { ...job, text: text.length <= job.max ? text : '' }
    }),
  )
  return {
    done: results.filter((r) => r.text || r.before.trim()),
    failed: results.filter((r) => !r.text).length,
  }
}
