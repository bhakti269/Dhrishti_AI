import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { TEACHER, graphTitle, teacherDate, teacherMessage } from '../lib/teacherWords.js'
import ResultsPage from './ResultsPage.jsx'
import ReviewScreen from './ReviewScreen.jsx'

// The teacher's pages: upload a photo, see every graph, open one to review,
// and see the pilot results (#/teacher/results).
export default function TeacherPage({ id, lang }) {
  const t = TEACHER[lang]
  return (
    <div className="app teacher">
      <div className="page-head">
        <h1>{t.heading}</h1>
        <p className="tagline">{t.tagline}</p>
      </div>
      <main>
        {id === 'results' ? (
          <ResultsPage lang={lang} />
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
          <code>.venv\Scripts\python -m uvicorn app.main:app --reload</code>
          {t.startBackend[2]}
        </p>
      </div>
    )
  }

  return (
    <>
      <Upload health={health} lang={lang} />
      <p>
        <a href="#/teacher/results">{t.toResults}</a>
      </p>
      <section aria-labelledby="graphs-title">
        <h2 id="graphs-title">{t.yourGraphs}</h2>
        {graphs === null && <p>{t.loading}</p>}
        {graphs?.length === 0 && <p>{t.noGraphs}</p>}
        {graphs?.length > 0 && (
          <table className="graph-list">
            <thead>
              <tr>
                <th scope="col">{t.colGraph}</th>
                <th scope="col">{t.colStatus}</th>
                <th scope="col">{t.colUploaded}</th>
              </tr>
            </thead>
            <tbody>
              {graphs.map((g) => (
                <tr key={g.id}>
                  <td>
                    <a href={`#/teacher/${g.id}`}>{graphTitle(g, lang)}</a>
                  </td>
                  <td>
                    <span className={`badge ${g.status}`}>{t.status[g.status] ?? g.status}</span>
                  </td>
                  <td>{teacherDate(g.created_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

function Upload({ health, lang }) {
  const t = TEACHER[lang]
  const [file, setFile] = useState(null)
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!file) {
      setError('chooseFirst')
      return
    }
    setBusy(true)
    setError('')
    try {
      const record = await api.upload(file, question)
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
      <form onSubmit={submit}>
        <label className="stack">
          <span>{t.photoLabel}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] ?? null)} />
        </label>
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
        <p className="hint">
          Read by {health ? reader : '…'}. Upload textbook graphs only, never anything about students.
        </p>
        {health?.extractor === 'mock' && (
          <p className="hint">
            Demo mode: every upload returns the Bus A sample table, not an AI reading of the photo.
            Use backend/samples/bus-a.png to try the workflow, or correct the table manually before locking.
          </p>
        )}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? t.uploadBusy : t.uploadButton}
        </button>
        <p role="alert" className="form-error">
          {error === 'chooseFirst' ? t.chooseFirst : teacherMessage(error, lang)}
        </p>
      </form>
    </section>
  )
}
