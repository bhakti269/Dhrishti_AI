import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { describeEvent, formatSeconds } from '../lib/pilot.js'
import { TEACHER, teacherDate, teacherMessage } from '../lib/teacherWords.js'
import { UI } from '../lib/words.js'

// The teacher's pilot results: the measures from the research plan, and one
// card per attempt to mark. Accuracy comes from the teacher's marks; the AI's
// verdict is shown only as a suggestion.

export default function ResultsPage({ lang }) {
  const t = TEACHER[lang]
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
        <p>{teacherMessage(error, lang)}</p>
      </div>
    )
  }
  if (!attempts) return <p>{t.loading}</p>

  return (
    <>
      <p>
        <a href="#/teacher">{t.backToGraphs}</a>
      </p>
      <h2>{t.resultsTitle}</h2>
      <Measures summary={summary} lang={lang} />

      <section aria-labelledby="attempts-title">
        <h2 id="attempts-title">{t.attemptsTitle(attempts.length)}</h2>
        <p className="hint">{t.attemptsHelp}</p>
        <p>
          <a className="button-link" href={api.exportUrl} download>
            {t.download}
          </a>
        </p>
        {attempts.length === 0 && <p>{t.noAttempts}</p>}
        {attempts.map((a) => (
          <AttemptCard key={a.id} attempt={a} lang={lang} onChange={load} />
        ))}
      </section>

      {attempts.length > 0 && <DeleteAll lang={lang} onDone={load} />}
    </>
  )
}

function Measures({ summary, lang }) {
  const t = TEACHER[lang]
  const rows = [
    [t.rowTable, summary.table],
    [t.rowDrishti, summary.drishti],
  ]
  return (
    <section className="card" aria-labelledby="measures-title">
      <h3 id="measures-title">{t.measures}</h3>
      <p className="target">
        <strong>{t.finalTask}</strong> {t.finalTaskMet(summary.final_task_met, summary.final_task_learners)}
        <br />
        <span className="hint">
          {t.target} {teacherMessage(summary.target, lang)}
        </span>
      </p>
      <table className="graph-list">
        <caption>{t.comparison}</caption>
        <thead>
          <tr>
            <th scope="col">{t.colCondition}</th>
            <th scope="col">{t.colAttempts}</th>
            <th scope="col">{t.colFinished}</th>
            <th scope="col">{t.colCorrect}</th>
            <th scope="col">{t.colTime}</th>
            <th scope="col">{t.colHints}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, c]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{c.attempts}</td>
              <td>{c.finished}</td>
              <td>{c.marked ? t.ofMarked(c.correct, c.marked) : '—'}</td>
              <td>{formatSeconds(c.median_seconds, lang)}</td>
              <td>{c.mean_hints ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">{t.correctMeans}</p>
    </section>
  )
}

function yesNo(value) {
  return value === null ? '' : value ? 'yes' : 'no'
}

function fromYesNo(text) {
  return text === '' ? null : text === 'yes'
}

function AttemptCard({ attempt: a, lang, onChange }) {
  const t = TEACHER[lang]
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
    setStatus('saving')
    try {
      await api.markAttempt(a.id, { right_answer: fromYesNo(right), two_readings: fromYesNo(two), note })
      setStatus('savedMarks')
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
        {t.condition[a.condition]}
        {a.condition === 'drishti' && `, ${a.coaching ? t.coachingOn : t.coachingOff}`} · {t.langName[a.lang]} ·{' '}
        {t.started(teacherDate(a.started_at, lang))}
      </p>
      <dl className="facts">
        <div>
          <dt>{t.time}</dt>
          <dd>{finished ? formatSeconds(a.seconds, lang) : t.notFinished}</dd>
        </div>
        <div>
          <dt>{t.hints}</dt>
          <dd>{a.hints}</dd>
        </div>
        <div>
          <dt>{t.answersSent}</dt>
          <dd>{a.answers}</dd>
        </div>
        <div>
          <dt>{t.controlsUsed}</dt>
          <dd>{a.controls}</dd>
        </div>
        <div>
          <dt>{t.aiSuggests}</dt>
          <dd>{a.ai_verdict ? t.aiVerdict[a.ai_verdict] ?? a.ai_verdict : '—'}</dd>
        </div>
      </dl>

      {finished && (
        <>
          <p className="final-answer">
            <strong>{t.finalAnswer}</strong> {a.final_answer || <em>{t.empty}</em>}
          </p>
          <form className="marks" onSubmit={save}>
            <label>
              <span>{t.markRight}</span>
              <select value={right} onChange={(e) => setRight(e.target.value)}>
                <option value="">{t.notMarked}</option>
                <option value="yes">{t.yes}</option>
                <option value="no">{t.no}</option>
              </select>
            </label>
            <label>
              <span>{t.markTwo}</span>
              <select value={two} onChange={(e) => setTwo(e.target.value)}>
                <option value="">{t.notMarked}</option>
                <option value="yes">{t.yes}</option>
                <option value="no">{t.no}</option>
              </select>
            </label>
            <label className="stack">
              <span>{t.note}</span>
              <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="submit" className="primary" disabled={!changed}>
              {t.saveMarks}
            </button>
          </form>
        </>
      )}

      <div className="row-buttons">
        <button type="button" onClick={toggleEvents} aria-expanded={Boolean(events)}>
          {events ? t.hideEvents : t.showEvents}
        </button>
        <button type="button" className={confirmDelete ? 'danger' : ''} onClick={remove}>
          {confirmDelete ? t.deleteSure : t.deleteAttempt}
        </button>
      </div>
      <p role="status" className="hint">
        {status === 'saving' || status === 'savedMarks' ? t[status] : teacherMessage(status, lang)}
      </p>
      {events && <EventList events={events} lang={lang} />}
    </article>
  )
}

function EventList({ events, lang }) {
  const t = TEACHER[lang]
  if (events.length === 0) return <p className="hint">{t.nothingLogged}</p>
  return (
    <ol className="events">
      {events.map((e, i) => (
        <li key={i}>
          <span className="time">{UI[lang].seconds((e.t / 1000).toFixed(1))}</span> {describeEvent(e, lang)}
        </li>
      ))}
    </ol>
  )
}

function DeleteAll({ lang, onDone }) {
  const t = TEACHER[lang]
  const [sure, setSure] = useState(false)
  const [status, setStatus] = useState('') // an error message, or how many were deleted

  async function run() {
    try {
      const { deleted } = await api.deleteAllAttempts()
      setStatus(deleted)
      setSure(false)
      onDone()
    } catch (err) {
      setStatus(err.message)
    }
  }

  return (
    <section className="card danger-zone" aria-labelledby="delete-title">
      <h3 id="delete-title">{t.studyEnds}</h3>
      <p>{t.deleteAllHelp}</p>
      <label className="confirm">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />{' '}
        {t.deleteAllConfirm}
      </label>
      <button type="button" className="danger" disabled={!sure} onClick={run}>
        {t.deleteAll}
      </button>
      <p role="status" className="hint">
        {typeof status === 'number' ? t.deletedAll(status) : teacherMessage(status, lang)}
      </p>
    </section>
  )
}
