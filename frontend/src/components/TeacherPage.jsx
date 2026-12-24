import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { STATUS_TEXT } from '../lib/review.js'
import ResultsPage from './ResultsPage.jsx'
import ReviewScreen from './ReviewScreen.jsx'

// The teacher's pages: upload a photo, see every graph, open one to review,
// and see the pilot results (#/teacher/results).
export default function TeacherPage({ id }) {
  return (
    <div className="app teacher">
      <div className="page-head">
        <h1>Drishti AI: teacher</h1>
        <p className="tagline">Upload a graph, check what the AI read, and lock it for your students.</p>
      </div>
      <main>{id === 'results' ? <ResultsPage /> : id ? <ReviewScreen id={id} /> : <GraphList />}</main>
    </div>
  )
}

function GraphList() {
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
        <p>{error}</p>
        <p>
          Start it from the <code>backend</code> folder with{' '}
          <code>.venv\Scripts\python -m uvicorn app.main:app --reload</code>, then reload this page.
        </p>
      </div>
    )
  }

  return (
    <>
      <Upload health={health} />
      <p>
        <a href="#/teacher/results">Pilot results: times, hints and marking →</a>
      </p>
      <section aria-labelledby="graphs-title">
        <h2 id="graphs-title">Your graphs</h2>
        {graphs === null && <p>Loading…</p>}
        {graphs?.length === 0 && <p>No graphs yet. Upload a photo above.</p>}
        {graphs?.length > 0 && (
          <table className="graph-list">
            <thead>
              <tr>
                <th scope="col">Graph</th>
                <th scope="col">Status</th>
                <th scope="col">Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {graphs.map((g) => (
                <tr key={g.id}>
                  <td>
                    <a href={`#/teacher/${g.id}`}>{g.table?.title || 'Untitled graph'}</a>
                  </td>
                  <td>
                    <span className={`badge ${g.status}`}>{STATUS_TEXT[g.status] ?? g.status}</span>
                  </td>
                  <td>{new Date(g.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

function Upload({ health }) {
  const [file, setFile] = useState(null)
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!file) {
      setError('Choose a photo of the graph first.')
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

  const reader = health?.extractor === 'gemini' ? `Gemini (${health.model})` : 'the offline sample reader (no API key)'
  return (
    <section className="card" aria-labelledby="upload-title">
      <h2 id="upload-title">Upload a graph</h2>
      <form onSubmit={submit}>
        <label className="stack">
          <span>Photo or scan of the graph (JPEG, PNG or WEBP, up to 10 MB)</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] ?? null)} />
        </label>
        <label className="stack">
          <span>Question for your students</span>
          <textarea
            rows={2}
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="When did the bus stop, and how do you know?"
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
          {busy ? 'Reading the graph… (up to 30 seconds)' : 'Upload and read'}
        </button>
        <p role="alert" className="form-error">
          {error}
        </p>
      </form>
    </section>
  )
}
