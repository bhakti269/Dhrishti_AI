import { Capture } from './Capture.jsx'
import { useEffect, useState } from 'react'
import { GRAPHS as LESSONS } from '../data/graphs.js'
import { api } from '../lib/api.js'
import { TEACHER, graphTitle, teacherDate, teacherMessage } from '../lib/teacherWords.js'
import ResultsPage from './ResultsPage.jsx'
import ReviewScreen from './ReviewScreen.jsx'

// Windows keeps the backend's Python in another place than a Mac or Linux.
const VENV_PYTHON = navigator.userAgent.includes('Windows') ? '.venv\\Scripts\\python' : '.venv/bin/python'

// The teacher's pages: upload a photo, see every graph, open one to review,
// and see the pilot results (#/teacher/results).
export default function TeacherPage({ id, lang, judgeMode }) {
  const t = TEACHER[lang]
  return (
    <div className="app teacher">
      <div className="page-head">
        <h1>{t.heading}</h1>
        {!id && <p className="tagline">{t.tagline}</p>}
      </div>
      <nav className="tabs" aria-label={t.navLabel}>
        <a href="#/teacher" aria-current={id === 'results' ? undefined : id ? 'true' : 'page'}>
          {t.navGraphs}
        </a>
        <a href="#/teacher/results" aria-current={id === 'results' ? 'page' : undefined}>
          {t.navResults}
        </a>
      </nav>
      <main id="main-content" tabIndex={-1}>
        {id === 'results' ? (
          <ResultsPage lang={lang} judgeMode={judgeMode} />
        ) : id ? (
          <ReviewScreen id={id} lang={lang} />
        ) : (
          <GraphList lang={lang} />
        )}
      </main>
    </div>
  )
}

function GraphList({ lang }) {
  const t = TEACHER[lang]
  const [graphs, setGraphs] = useState(null)
  const [health, setHealth] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.health(), api.graphs()])
      .then(([h, g]) => {
        setHealth(h)
        setGraphs(g)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) {
    return (
      <div className="notice error" role="alert">
        <p>{teacherMessage(error, lang)}</p>
        <p>
          {t.startBackend[0]} <code>backend</code> {t.startBackend[1]}{' '}
          <code>{VENV_PYTHON} -m uvicorn app.main:app --reload</code>
          {t.startBackend[2]}
        </p>
      </div>
    )
  }

  const waiting = graphs?.filter((g) => g.status !== 'LOCKED' && g.status !== 'UNSUPPORTED').length
  return (
    <>
      <Upload health={health} lang={lang} />
      <section aria-labelledby="graphs-title">
        <h2 id="graphs-title">{t.yourGraphs}</h2>
        {waiting > 0 && <p>{t.waiting(waiting)}</p>}
        {graphs === null && <p>{t.loading}</p>}
        {graphs?.length === 0 && <p>{t.noGraphs}</p>}
        {graphs?.length > 0 && (
          // On a phone each row is a card. The roles keep it a table for screen readers.
          <table className="graph-list" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">{t.colGraph}</th>
                <th role="columnheader">{t.colStatus}</th>
                <th role="columnheader">{t.colUploaded}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {graphs.map((g) => (
                <tr key={g.id} role="row">
                  <td role="cell">
                    <a href={`#/teacher/${g.id}`}>{graphTitle(g, lang)}</a>
                  </td>
                  <td role="cell">
                    <span className={`badge ${g.status}`}>{t.status[g.status] ?? g.status}</span>
                  </td>
                  <td role="cell">{teacherDate(g.created_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <details className="help built-in">
        <summary>{t.builtIn(LESSONS.length)}</summary>
        <p className="shortcut-note">{t.builtInHelp}</p>
        <ol>
          {LESSONS.map((g) => (
            <li key={g.id}>
              <strong>{g.title[lang]}</strong>
              <br />
              {g.question[lang]}
            </li>
          ))}
        </ol>
      </details>
    </>
  )
}

function Upload({ health, lang }) {
  const t = TEACHER[lang]
  const [file, setFile] = useState(null)
  const [crop, setCrop] = useState(null)
  const [result, setResult] = useState(null)
  const ready = result?.decision === 'ready' || (result?.decision === 'check' && result.confirmed)
  function change(next) {
    setResult(null)
    setError('')
    setCrop(next)
  }
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!file) {
      setError('chooseFirst')
      return
    }
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const record = await api.upload(file, question, crop, result.confirmed)
      window.location.hash = `#/teacher/${record.id}`
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const reader = health?.extractor === 'gemini' ? `Gemini (${health.model})` : t.offlineReader
  return (
    <section className="card" aria-labelledby="upload-title">
      <h2 id="upload-title">{t.uploadTitle}</h2>
      <p className="hint">{t.supportedHelp}</p>
      <form onSubmit={submit}>
        <label className="stack">
          <span>{t.photoLabel}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => {
            change({left:0,top:0,right:100,bottom:100})
            setFile(e.target.files[0] ?? null)
          }} />
        </label>
        {file && <Capture {...{file,crop,change,result,setResult,lang,busy}} />}
        <label className="stack">
          <span>{t.questionLabel}</span>
          <textarea
            rows={2}
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t.questionExample}
          />
        </label>
        <p className="hint">{t.readBy(health ? reader : '…')}</p>
        {health?.extractor === 'mock' && <p className="hint">{t.demoMode}</p>}
        <button className="primary" type="submit" disabled={busy || !ready}>
          {busy ? t.uploadBusy : t.uploadButton}
        </button>
        <p role="alert" className="form-error">
          {error === 'chooseFirst' ? t.chooseFirst : teacherMessage(error, lang)}
        </p>
      </form>
    </section>
  )
}
