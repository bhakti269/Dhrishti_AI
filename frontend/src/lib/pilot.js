// Pilot study helpers, shared by the student page and the teacher's results.

import { TEACHER } from './teacherWords.js'
import { UI } from './words.js'

// The same rule as the backend: a code with a number ("L3"), never a name.
export function learnerCodeProblem(code) {
  const c = code.trim()
  if (!c) return 'empty'
  if (!/^[A-Za-z0-9 -]{1,20}$/.test(c)) return 'chars'
  if (!/[0-9]/.test(c)) return 'noNumber'
  return null
}

// The final answer: what is in the answer box, else the last answer sent to the
// assistant. A direct question ("How do I play it?") is never the final answer.
export function finalAnswer(boxText, turns) {
  const typed = boxText.trim()
  if (typed) return typed
  const sent = [...turns].reverse().find((t) => t.role === 'student' && !t.question)
  return sent ? sent.text : ''
}

// Collects control presses during an attempt and sends them in batches.
// `send(events)` returns a promise; failed batches are kept and sent again.
export class EventLog {
  constructor(send, now = () => performance.now()) {
    this.send = send
    this.now = now
    this.start = now()
    this.pending = []
    this.sending = null
    this.batch = null
  }

  add(kind, detail = '') {
    const t = Math.min(Math.max(Math.round(this.now() - this.start), 0), 6 * 3600 * 1000)
    this.pending.push({ t, kind, detail: String(detail).slice(0, 40) })
  }

  async flush() {
    // One queue consumer; a retried request reuses its batch identifier.
    if (this.sending) return this.sending
    const drain = async () => {
      while (this.batch || this.pending.length) {
        if (!this.batch) this.batch = { id: globalThis.crypto.randomUUID(), events: this.pending.splice(0, 200) }
        await this.send(this.batch.events, this.batch.id)
        this.batch = null
      }
    }
    this.sending = drain()
    try {
      await this.sending
    } finally {
      this.sending = null
    }
  }
}

export function formatSeconds(s, lang = 'en') {
  if (s === null || s === undefined) return '—'
  const whole = Math.round(s)
  const m = Math.floor(whole / 60)
  return m > 0 ? UI[lang].minutesSeconds(m, whole % 60) : UI[lang].seconds(whole)
}

export function describeEvent(e, lang = 'en') {
  const t = TEACHER[lang]
  if (e.kind === 'tutor') {
    try {
      const d = JSON.parse(e.detail)
      const reply = t.assistantSaid(d.level, d.verdict && (t.aiVerdict[d.verdict] ?? d.verdict), d.reply)
      const focus = t.misconception[d.misconception]
      return focus ? `${reply} · ${t.misconceptionLabel}: ${focus}` : reply
    } catch {
      return t.assistantReply
    }
  }
  const name = t.events[e.kind] ?? e.kind
  if (e.kind === 'step' && /^\d+$/.test(e.detail)) return `${name} ${Number(e.detail) + 1}`
  const detail = t.eventDetails[e.kind]?.[e.detail] ?? e.detail
  return detail ? `${name}: ${detail}` : name
}
