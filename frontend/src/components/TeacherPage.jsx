import { Capture } from './Capture.jsx'
import { useEffect, useRef, useState } from 'react'
import { GRAPHS as LESSONS } from '../data/graphs.js'
import { api } from '../lib/api.js'
import { canOpenCamera, fileSize, openCamera, preparePhoto, snapshot } from '../lib/photo.js'
import { TEACHER, graphTitle, teacherDate, teacherMessage } from '../lib/teacherWords.js'
import Icon from './Icon.jsx'
import ResultsPage from './ResultsPage.jsx'
import ReviewScreen, { DeleteGraph } from './ReviewScreen.jsx'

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
          <Icon name="graphs" />{t.navGraphs}
        </a>
        <a href="#/teacher/results" aria-current={id === 'results' ? 'page' : undefined}>
          <Icon name="results" />{t.navResults}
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
  const [deleted, setDeleted] = useState('') // the title of the graph deleted last
  const heading = useRef(null)

  function removed(graph) {
    setGraphs((all) => all.filter((g) => g.id !== graph.id))
    setDeleted(graphTitle(graph, lang))
    heading.current?.focus() // the button that had the focus is gone
  }

  const reload = () => api.graphs().then(setGraphs, (e) => setError(e.message))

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
        <h2 id="graphs-title" ref={heading} tabIndex={-1}>{t.yourGraphs}</h2>
        <p role="status" className="list-status">{deleted && t.graphDeleted(deleted)}</p>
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
                <th role="columnheader">{t.colDelete}</th>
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
                  <td role="cell" className="delete-cell">
                    {g.status === 'LOCKED' ? (
                      <span className="hint">{t.deleteLocked}</span>
                    ) : (
                      <DeleteGraph
                        id={g.id}
                        revision={g.revision}
                        lang={lang}
                        title={graphTitle(g, lang)}
                        onDeleted={() => removed(g)}
                        onConflict={reload}
                      />
                    )}
                  </td>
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

// Only a phone or tablet opens its camera app from a file input: "phone".
// A laptop would show its file window again, so the page shows the laptop's
// camera itself: "laptop". With neither there is no camera button.
const cameraKind = () => ('capture' in document.createElement('input') ? 'phone' : canOpenCamera() ? 'laptop' : null)

const OWN_ERRORS = ['chooseFirst', 'photoUnreadable', 'cameraBlocked', 'cameraFailed'] // the rest come from the backend

function Upload({ health, lang }) {
  const t = TEACHER[lang]
  const [photo, setPhoto] = useState(null) // { file, width, height, url }
  const [preparing, setPreparing] = useState(false)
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
  const [camera] = useState(cameraKind)
  const [live, setLive] = useState(null) // the laptop camera's picture, while it is open
  const cameraInput = useRef(null)
  const galleryInput = useRef(null)
  const video = useRef(null)
  const takeButton = useRef(null)
  const chooseButton = useRef(null)
  const focusBack = useRef(false)
  const onPage = useRef(true)
  const waiting = busy || preparing

  // The preview holds the photo in memory until it is let go.
  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo])

  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  // Show the laptop camera, and switch it off (its light too) when it is
  // closed or the teacher leaves the page.
  useEffect(() => {
    if (!live) return
    video.current.srcObject = live
    return () => live.getTracks().forEach((track) => track.stop())
  }, [live])

  // The camera's buttons are gone once it closes: put the keyboard back on
  // the button that opened it, as soon as that button can be used again.
  useEffect(() => {
    if (!focusBack.current || live || waiting) return
    focusBack.current = false
    takeButton.current?.focus()
  }, [live, waiting])

  async function openLive() {
    setError('')
    try {
      const stream = await openCamera()
      // The teacher may have left while the browser asked for permission.
      if (onPage.current) setLive(stream)
      else stream.getTracks().forEach((track) => track.stop())
    } catch (err) {
      setError(err.name === 'NotAllowedError' ? 'cameraBlocked' : 'cameraFailed')
    }
  }

  function closeLive() {
    focusBack.current = true
    setLive(null)
  }

  async function snap() {
    try {
      const file = await snapshot(video.current)
      closeLive()
      pick(file)
    } catch (err) {
      closeLive()
      setError(err.message)
    }
  }

  async function pick(file) {
    if (!file) return
    setError('')
    setPreparing(true)
    try {
      const ready = await preparePhoto(file)
      change({left:0,top:0,right:100,bottom:100})
      setPhoto({ ...ready, url: URL.createObjectURL(ready.file) })
    } catch (err) {
      setPhoto(null)
      setError(err.message)
    }
    setPreparing(false)
  }

  function removePhoto() {
    setPhoto(null)
    setError('')
    chooseButton.current?.focus() // the remove button is gone
  }

  function chosen(e) {
    const file = e.target.files[0]
    e.target.value = '' // so the same photo can be chosen again
    pick(file)
  }

  async function submit(e) {
    e.preventDefault()
    if (!photo) {
      setError('chooseFirst')
      return
    }
    if (!ready || waiting || live) return
    setBusy(true)
    setError('')
    try {
      const record = await api.upload(photo.file, question, crop, result.confirmed)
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
        {/* A photo can also be dropped on this area */}
        <div
          className="photo-pick"
          role="group"
          aria-labelledby="photo-label"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (!waiting) pick(e.dataTransfer.files[0])
          }}
        >
          <p id="photo-label" className="photo-label">
            {t.photoLabel}
          </p>
          {live ? (
            <div className="camera-live" onKeyDown={(e) => e.key === 'Escape' && closeLive()}>
              {/* Not mirrored, so the words on the page can be read */}
              <video ref={video} autoPlay playsInline muted aria-label={t.cameraView} />
              <p className="hint">{t.cameraTips}</p>
              <div className="row-buttons">
                <button type="button" className="primary" autoFocus onClick={snap}>
                  {t.cameraSnap}
                </button>
                <button type="button" onClick={closeLive}>
                  {t.cameraClose}
                </button>
              </div>
            </div>
          ) : (
            <div className="row-buttons">
              {camera && (
                <button
                  ref={takeButton}
                  type="button"
                  disabled={waiting}
                  onClick={camera === 'phone' ? () => cameraInput.current.click() : openLive}
                >
                  <Icon name="camera" />{t.takePhoto}
                </button>
              )}
              <button ref={chooseButton} type="button" disabled={waiting} onClick={() => galleryInput.current.click()}>
                <Icon name="photo" />{t.choosePhoto}
              </button>
            </div>
          )}
          {/* capture opens the back camera straight away; without it the phone shows its photos */}
          <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={chosen} />
          <input ref={galleryInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={chosen} />
          {!live && <p className="hint">{camera === 'phone' ? t.photoTips : t.dropHint}</p>}
          <p role="status" className="photo-status">
            {preparing ? t.photoPreparing : photo ? t.photoReady(fileSize(photo.file.size)) : ''}
          </p>
          {photo && (
            <>
              <Capture file={photo.file} url={photo.url} alt={t.photoPreviewAlt} {...{crop,change,result,setResult,lang,busy}} />
              <div className="row-buttons">
                <button type="button" className="danger" disabled={waiting} onClick={removePhoto}>
                  {t.removePhoto}
                </button>
              </div>
            </>
          )}
        </div>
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
        <button className="primary" type="submit" disabled={waiting || !!live || (!!photo && !ready)}>
          {busy ? t.uploadBusy : t.uploadButton}
        </button>
        <p role="alert" className="form-error">
          {OWN_ERRORS.includes(error) ? t[error] : teacherMessage(error, lang)}
        </p>
      </form>
    </section>
  )
}
