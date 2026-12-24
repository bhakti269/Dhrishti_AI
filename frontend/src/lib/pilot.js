// Pilot study helpers, shared by the student page and the teacher's results.

export const CONDITION = { drishti: 'Drishti AI', table: 'Spoken table' }
export const AI_VERDICT = { correct: 'correct', partly: 'partly right', not_yet: 'not yet' }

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
  }

  add(kind, detail = '') {
    const t = Math.min(Math.max(Math.round(this.now() - this.start), 0), 6 * 3600 * 1000)
    this.pending.push({ t, kind, detail: String(detail).slice(0, 40) })
  }

  async flush() {
    if (this.sending) await this.sending.catch(() => {})
    if (this.pending.length === 0) return
    const batch = this.pending.splice(0, 200)
    this.sending = this.send(batch)
    try {
      await this.sending
    } catch (err) {
      this.pending.unshift(...batch) // try again next time
      throw err
    } finally {
      this.sending = null
    }
    if (this.pending.length) await this.flush()
  }
}

export function formatSeconds(s) {
  if (s === null || s === undefined) return '—'
  const whole = Math.round(s)
  const m = Math.floor(whole / 60)
  return m > 0 ? `${m} min ${whole % 60} s` : `${whole} s`
}

const EVENT_TEXT = {
  info: 'Graph information',
  play: 'Play',
  pause: 'Pause',
  step: 'Step to reading',
  mark_start: 'Mark section start',
  mark_end: 'Mark section end',
  replay: 'Replay section',
  speed: 'Speed',
  lang: 'Language',
  voice: 'App voice',
  contrast: 'Steady version',
  listen: 'Voice typing',
  answer: 'Answer',
  question: 'Asked the assistant',
  hint: 'Asked for a hint',
  tutor: 'Assistant',
  final: 'Final answer',
}

export function describeEvent(e) {
  if (e.kind === 'tutor') {
    try {
      const d = JSON.parse(e.detail)
      const verdict = d.verdict ? `, AI: ${AI_VERDICT[d.verdict] ?? d.verdict}` : ''
      return `Assistant (hints used ${d.level}${verdict}): ${d.reply}`
    } catch {
      return 'Assistant reply'
    }
  }
  const name = EVENT_TEXT[e.kind] ?? e.kind
  if (e.kind === 'step' && /^\d+$/.test(e.detail)) return `${name} ${Number(e.detail) + 1}`
  return e.detail ? `${name}: ${e.detail}` : name
}
