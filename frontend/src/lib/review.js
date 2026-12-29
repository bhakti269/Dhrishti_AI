// Helpers for the teacher's review form. Plain functions, so they are easy to test.
// The form keeps numbers as typed text; they are only turned into numbers on save.

// When the AI could not read the photo there is no table. The form then starts
// empty, never with made-up numbers, so nothing can be saved or locked until the
// teacher has typed every value from the photo (or the AI reads it again).
const EMPTY_AXIS = { label: '', unit: '', min: '', max: '', tick_step: '' }
const EMPTY_POINTS = [{ x: '', y: '' }, { x: '', y: '' }]

function axisForm(axis, labelHi, labelKn) {
  const a = axis ?? EMPTY_AXIS
  return {
    label: a.label,
    label_hi: labelHi ?? '',
    label_kn: labelKn ?? '',
    unit: a.unit,
    min: String(a.min),
    max: String(a.max),
    tick_step: String(a.tick_step),
  }
}

// A backend record -> what the form shows.
export function recordToForm(record) {
  const table = record.table
  const hi = record.hindi ?? {}
  const kn = record.kannada ?? {}
  return {
    title: table?.title ?? '',
    title_hi: hi.title ?? '',
    title_kn: kn.title ?? '',
    question: record.question ?? '',
    question_hi: hi.question ?? '',
    question_kn: kn.question ?? '',
    x: axisForm(table?.x_axis, hi.x_label, kn.x_label),
    y: axisForm(table?.y_axis, hi.y_label, kn.y_label),
    points: (table?.points ?? EMPTY_POINTS).map((p) => ({
      x: String(p.x),
      y: String(p.y),
    })),
    confidence_notes: table?.confidence_notes ?? '',
  }
}

export function toNumber(text) {
  const clean = String(text).trim().replace(',', '.')
  if (clean === '') return NaN
  return Number(clean)
}

// The form -> what the backend saves. Returns { edit, errors }: errors lists
// anything that is not a number, so nothing half-typed is ever sent.
export function formToEdit(form) {
  const errors = []
  const num = (text, what) => {
    const n = toNumber(text)
    if (!Number.isFinite(n)) errors.push(`${what} is not a number.`)
    return n
  }
  const axis = (a, name) => ({
    label: a.label.trim(),
    unit: a.unit.trim(),
    min: num(a.min, `The ${name} axis minimum`),
    max: num(a.max, `The ${name} axis maximum`),
    tick_step: num(a.tick_step, `The ${name} axis step`),
  })
  const table = {
    title: form.title.trim(),
    x_axis: axis(form.x, 'x'),
    y_axis: axis(form.y, 'y'),
    points: form.points.map((p, i) => ({
      x: num(p.x, `Reading ${i + 1}: x`),
      y: num(p.y, `Reading ${i + 1}: y`),
    })),
    confidence_notes: form.confidence_notes,
  }
  const typedIn = (code) => ({
    title: form[`title_${code}`].trim(),
    question: form[`question_${code}`].trim(),
    x_label: form.x[`label_${code}`].trim(),
    y_label: form.y[`label_${code}`].trim(),
  })
  const edit = { table, question: form.question.trim(), hindi: typedIn('hi'), kannada: typedIn('kn') }
  return { edit, errors }
}

// The form as a graph the picture and the sound can use, or null while it
// is not complete enough to draw.
export function previewGraph(form) {
  const { edit, errors } = formToEdit(form)
  const { x_axis: xa, y_axis: ya, points } = edit.table
  if (errors.length || points.length < 2 || points.length > 100) return null
  if (!(xa.max > xa.min && ya.max > ya.min && xa.tick_step > 0 && ya.tick_step > 0)) return null
  if ([xa, ya].some((a) => a.tick_step < 1e-6 || Math.max(Math.abs(a.min), Math.abs(a.max), a.tick_step) > 1e12 ||
    a.min + a.tick_step <= a.min || a.max - a.tick_step >= a.max || (a.max - a.min) / a.tick_step > 200)) return null
  if (points.some((p) => p.x < xa.min || p.x > xa.max || p.y < ya.min || p.y > ya.max)) return null
  for (let i = 1; i < points.length; i += 1) if (points[i].x <= points[i - 1].x) return null
  const words = (en, field) => ({ en, hi: edit.hindi[field] || en, kn: edit.kannada[field] || en })
  return {
    id: 'preview',
    title: words(edit.table.title, 'title'),
    question: words(edit.question, 'question'),
    x_axis: { ...xa, label: words(xa.label, 'x_label') },
    y_axis: { ...ya, label: words(ya.label, 'y_label') },
    points,
  }
}

// Put a suggested grid value into one reading. Returns a new form.
export function applySuggestion(form, flag) {
  const i = flag.point - 1
  return {
    ...form,
    points: form.points.map((p, k) => (k === i ? { ...p, [flag.axis]: String(flag.suggestion) } : p)),
  }
}

// Has the teacher changed anything since the last save?
export function sameForm(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}
