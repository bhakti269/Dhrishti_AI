import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { AI_VERDICT, CONDITION, describeEvent, formatSeconds } from '../lib/pilot.js'

// The teacher's pilot results: the measures from the research plan, and one
// card per attempt to mark. Accuracy comes from the teacher's marks; the AI's
// verdict is shown only as a suggestion.

export default function ResultsPage() {
  const [attempts, setAttempts] = useState(null)
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    Promise.all([api.attempts(), api.summary()])
      .then(([a, s]) => {
        setAttempts(a)
        setSummary(s)
        setError('')
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  if (error) {
    return (
      <div className="notice error" role="alert">
        <p>{error}</p>
      </div>
    )
  }
  if (!attempts) return <p>Loading…</p>

  return (
    <>
      <p>
        <a href="#/teacher">← Back to your graphs</a>
      </p>
      <h2>Pilot results</h2>
      <Measures summary={summary} />

      <section aria-labelledby="attempts-title">
        <h2 id="attempts-title">Attempts ({attempts.length})</h2>
        <p className="hint">
          Mark each final answer yourself. The AI&apos;s verdict is only a suggestion. Learners appear by code,
          never by name. Attempts are deleted automatically after 90 days.
        </p>
        <p>
          <a className="button-link" href={api.exportUrl} download>
            Download all as a spreadsheet (CSV)
          </a>
        </p>
        {attempts.length === 0 && (
          <p>No attempts yet. Start a pilot session on the student page (open “Pilot session”).</p>
        )}
        {attempts.map((a) => (
          <AttemptCard key={a.id} attempt={a} onChange={load} />
        ))}
      </section>

      {attempts.length > 0 && <DeleteAll onDone={load} />}
    </>
  )
}

function Measures({ summary }) {
  const rows = [
    ['Spoken table (baseline)', summary.table],
    ['Drishti AI, coaching on', summary.drishti],
  ]
  return (
    <section className="card" aria-labelledby="measures-title">
      <h3 id="measures-title">Measures</h3>
      <p className="target">
        <strong>Final task (coaching off):</strong> {summary.final_task_met} of {summary.final_task_learners}{' '}
        marked learners named the stop and justified it with two readings.
        <br />
        <span className="hint">Target: {summary.target}</span>
      </p>
      <table className="graph-list">
        <caption>Comparison of the two conditions (from your marks)</caption>
        <thead>
          <tr>
            <th scope="col">Condition</th>
            <th scope="col">Attempts</th>
            <th scope="col">Finished</th>
            <th scope="col">Correct of marked</th>
            <th scope="col">Median time</th>
            <th scope="col">Hints (mean)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, c]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{c.attempts}</td>
              <td>{c.finished}</td>
              <td>{c.marked ? `${c.correct} of ${c.marked}` : '—'}</td>
              <td>{formatSeconds(c.median_seconds)}</td>
              <td>{c.mean_hints ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">“Correct” means both marks are Yes: the right part of the graph, and two readings as evidence.</p>
    </section>
  )
}

function yesNo(value) {
  return value === null ? '' : value ? 'yes' : 'no'
}

function fromYesNo(text) {
  return text === '' ? null : text === 'yes'
}

function AttemptCard({ attempt: a, onChange }) {
  const [right, setRight] = useState(yesNo(a.right_answer))
  const [two, setTwo] = useState(yesNo(a.two_readings))
  const [note, setNote] = useState(a.note)
  const [status, setStatus] = useState('')
  const [events, setEvents] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const finished = Boolean(a.ended_at)
  const changed = right !== yesNo(a.right_answer) || two !== yesNo(a.two_readings) || note !== a.note

  async function save(e) {
    e.preventDefault()
    setStatus('Saving…')
    try {
      await api.markAttempt(a.id, { right_answer: fromYesNo(right), two_readings: fromYesNo(two), note })
      setStatus('Saved.')
      onChange()
    } catch (err) {
      setStatus(err.message)
    }
  }

  async function toggleEvents() {
    if (events) {
      setEvents(null)
      return
    }
    try {
      setEvents(await api.attemptEvents(a.id))
    } catch (err) {
      setStatus(err.message)
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    try {
      await api.deleteAttempt(a.id)
      onChange()
    } catch (err) {
      setStatus(err.message)
    }
  }

  const titleId = `attempt-${a.id}`
  return (
    <article className="card attempt" aria-labelledby={titleId}>
      <h3 id={titleId}>
        {a.learner} · {a.lesson_title}
      </h3>
      <p className="hint">
        {CONDITION[a.condition]}
        {a.condition === 'drishti' && (a.coaching ? ', coaching on' : ', coaching off (final task)')} ·{' '}
        {a.lang === 'hi' ? 'Hindi' : 'English'} · started {new Date(a.started_at).toLocaleString()}
      </p>
      <dl className="facts">
        <div>
          <dt>Time</dt>
          <dd>{finished ? formatSeconds(a.seconds) : 'Not finished'}</dd>
        </div>
        <div>
          <dt>Hints</dt>
          <dd>{a.hints}</dd>
        </div>
        <div>
          <dt>Answers sent</dt>
          <dd>{a.answers}</dd>
        </div>
        <div>
          <dt>Controls used</dt>
          <dd>{a.controls}</dd>
        </div>
        <div>
          <dt>AI suggests</dt>
          <dd>{a.ai_verdict ? AI_VERDICT[a.ai_verdict] ?? a.ai_verdict : '—'}</dd>
        </div>
      </dl>

      {finished && (
        <>
          <p className="final-answer">
            <strong>Final answer:</strong> {a.final_answer || <em>(empty)</em>}
          </p>
          <form className="marks" onSubmit={save}>
            <label>
              <span>Named the right part of the graph?</span>
              <select value={right} onChange={(e) => setRight(e.target.value)}>
                <option value="">Not marked</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label>
              <span>Justified it with two readings?</span>
              <select value={two} onChange={(e) => setTwo(e.target.value)}>
                <option value="">Not marked</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label className="stack">
              <span>Note (for example, which sound or instruction confused the learner)</span>
              <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="submit" className="primary" disabled={!changed}>
              Save marks
            </button>
          </form>
        </>
      )}

      <div className="row-buttons">
        <button type="button" onClick={toggleEvents} aria-expanded={Boolean(events)}>
          {events ? 'Hide what happened' : 'Show what happened'}
        </button>
        <button type="button" className={confirmDelete ? 'danger' : ''} onClick={remove}>
          {confirmDelete ? 'Really delete this attempt?' : 'Delete attempt'}
        </button>
      </div>
      <p role="status" className="hint">
        {status}
      </p>
      {events && <EventList events={events} />}
    </article>
  )
}

function EventList({ events }) {
  if (events.length === 0) return <p className="hint">Nothing logged yet.</p>
  return (
    <ol className="events">
      {events.map((e, i) => (
        <li key={i}>
          <span className="time">{(e.t / 1000).toFixed(1)} s</span> {describeEvent(e)}
        </li>
      ))}
    </ol>
  )
}

function DeleteAll({ onDone }) {
  const [sure, setSure] = useState(false)
  const [status, setStatus] = useState('')

  async function run() {
    try {
      const { deleted } = await api.deleteAllAttempts()
      setStatus(`Deleted ${deleted} attempts.`)
      setSure(false)
      onDone()
    } catch (err) {
      setStatus(err.message)
    }
  }

  return (
    <section className="card danger-zone" aria-labelledby="delete-title">
      <h3 id="delete-title">When the study ends</h3>
      <p>Delete every attempt and everything logged with it. This cannot be undone.</p>
      <label className="confirm">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I have downloaded what I
        need. Delete all pilot data.
      </label>
      <button type="button" className="danger" disabled={!sure} onClick={run}>
        Delete all pilot data
      </button>
      <p role="status" className="hint">
        {status}
      </p>
    </section>
  )
}
