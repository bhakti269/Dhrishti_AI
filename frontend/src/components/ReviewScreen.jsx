import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { AudioEngine } from '../lib/audioEngine.js'
import { applySuggestion, formToEdit, previewGraph, recordToForm, sameForm } from '../lib/review.js'
import { withFrequencies } from '../lib/sonify.js'
import { TEACHER, graphTitle, teacherDate, teacherMessage } from '../lib/teacherWords.js'
import GraphPicture from './GraphPicture.jsx'

const NO_MARK = { start: null, end: null }
// The languages a graph's text can be typed in: the end of the form's field
// names (title, title_hi, title_kn) and the names of the labels in TEACHER.
const TEXT_LANGUAGES = [
  { code: 'en', end: '', title: 'titleEn', question: 'questionEn', label: 'label' },
  { code: 'hi', end: '_hi', title: 'titleHi', question: 'questionHi', label: 'labelHi' },
  { code: 'kn', end: '_kn', title: 'titleKn', question: 'questionKn', label: 'labelKn' },
]

// The photo next to the table the AI read. The teacher corrects it, saves
// (the backend checks it again), and locks it. Only locked graphs reach students.
export default function ReviewScreen({ id, lang }) {
  const t = TEACHER[lang]
  const [record, setRecord] = useState(null)
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null) // the name of a message in TEACHER
  const [engine] = useState(() => new AudioEngine())
  const [listening, setListening] = useState(false)

  function show(r) {
    const f = recordToForm(r)
    setRecord(r)
    setForm(f)
    setSaved(f)
  }

  useEffect(() => {
    api.graph(id).then(show, (e) => setError(e.message))
    return () => engine.stop()
  }, [id, engine])

  const preview = useMemo(() => (form ? previewGraph(form) : null), [form])

  if (!record || !form) {
    return error ? <p role="alert" className="notice error">{teacherMessage(error, lang)}</p> : <p>{t.loading}</p>
  }

  const uploaded = teacherDate(record.created_at, lang)
  if (record.status === 'UNSUPPORTED') {
    return (
      <div className="review">
        <p><a href="#/teacher">{t.allGraphs}</a></p>
        <h2>{t.review} <span className="badge UNSUPPORTED">{t.status.UNSUPPORTED}</span></h2>
        <p role="alert" className="notice error">{t.unsupportedHelp}</p>
        <figure className="photo">
          <img src={api.imageUrl(id)} alt={t.photoAlt} />
        </figure>
      </div>
    )
  }
  const locked = record.status === 'LOCKED'
  const dirty = !sameForm(form, saved)
  const general = record.warnings.filter((w) => w.point === null)
  const flagsFor = (i) => record.warnings.filter((w) => w.point === i + 1)
  const blockers = [
    ...(record.table ? record.problems.map((p) => teacherMessage(p, lang)) : [t.noTable]),
    ...(!saved.question.trim() ? [t.noQuestion] : []),
    ...(dirty ? [t.unsaved] : []),
  ]
  const canLock = !locked && record.status === 'NEEDS_REVIEW' && blockers.length === 0 && confirmed

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const setAxis = (name, key, value) => setForm((f) => ({ ...f, [name]: { ...f[name], [key]: value } }))
  const setPoint = (i, key, value) =>
    setForm((f) => ({ ...f, points: f.points.map((p, k) => (k === i ? { ...p, [key]: value } : p)) }))

  async function run(action, done) {
    engine.stop()
    setListening(false)
    setBusy(true)
    setError('')
    setNotice(null)
    try {
      const result = await action()
      show(result)
      setNotice(done === 'readAgainDone' && result.status !== 'NEEDS_REVIEW' ? null : done)
      setConfirmed(false)
    } catch (e) {
      setError(e.message)
      if (e.status === 409) setConflict(true)
      setConfirmed(false)
    } finally {
      setBusy(false)
    }
  }

  function save() {
    const { edit, errors } = formToEdit(form)
    if (errors.length) {
      setNotice(null)
      setError(errors.join(' '))
      return
    }
    run(() => api.save(id, { ...edit, revision: record.revision }), 'saveDone')
  }

  function listen() {
    if (listening) {
      engine.stop()
      setListening(false)
      return
    }
    const notes = withFrequencies(preview.points)
    engine.play({
      notes,
      fromX: notes[0].x,
      toX: notes[notes.length - 1].x,
      secondsPerUnit: 1 / preview.x_axis.tick_step,
      tickStep: preview.x_axis.tick_step,
      onEnd: () => setListening(false),
    })
    setListening(true)
  }

  return (
    <div className="review">
      <p>
        <a href="#/teacher">{t.allGraphs}</a>
      </p>
      <h2>
        {t.review} {graphTitle(record, lang)}{' '}
        <span className={`badge ${record.status}`}>{t.status[record.status] ?? record.status}</span>
      </h2>
      <p className="hint">
        {record.extractor === 'mock' ? t.demoTableOn(uploaded) : t.readByOn(record.extractor, uploaded)}
      </p>
      {record.error && (
        <div className="notice error">
          <p>
            {record.status === 'REVIEW_REQUIRED' ? t.uncertainHelp : <>{t.couldNotRead} {teacherMessage(record.error, lang)}</>}
          </p>
          {record.status !== 'REVIEW_REQUIRED' && <p>{t.tryAgainHelp}</p>}
          <button type="button" disabled={busy} onClick={() => run(() => api.readAgain(id, record.revision), 'readAgainDone')}>
            {busy ? t.readingGraph : t.readAgain}
          </button>
        </div>
      )}

      <div className="review-grid">
        <figure className="photo">
          <img src={api.imageUrl(id)} alt={t.photoAlt} />
          <figcaption>{t.photoCaption}</figcaption>
        </figure>

        <fieldset className="review-form" disabled={locked || busy}>
          <legend className="sr-only">{t.tableLegend}</legend>

          {general.length > 0 && (
            <div className="notice warn">
              <h3>{t.pleaseCheck}</h3>
              <ul>
                {general.map((w, k) => (
                  <li key={k}>{teacherMessage(w.message, lang)}</li>
                ))}
              </ul>
            </div>
          )}

          <h3>{t.titleAndQuestion}</h3>
          {TEXT_LANGUAGES.map(({ code, end, title, question }) => (
            <div key={code} className="pair">
              <label className="stack">
                <span>{t[title]}</span>
                <input lang={code} value={form[`title${end}`]} onChange={(e) => set(`title${end}`, e.target.value)} />
              </label>
              <label className="stack">
                <span>{t[question]}</span>
                <textarea
                  lang={code}
                  rows={3}
                  maxLength={500}
                  value={form[`question${end}`]}
                  onChange={(e) => set(`question${end}`, e.target.value)}
                />
              </label>
            </div>
          ))}
          <p className="hint">{t.otherLanguagesHelp}</p>

          <h3>{t.axes}</h3>
          {['x', 'y'].map((name) => (
            <fieldset key={name} className="axis-row">
              <legend>{name === 'x' ? t.xAxis : t.yAxis}</legend>
              {TEXT_LANGUAGES.map(({ code, end, label }) => (
                <label key={code} className="stack">
                  <span>{t[label]}</span>
                  <input
                    lang={code}
                    value={form[name][`label${end}`]}
                    onChange={(e) => setAxis(name, `label${end}`, e.target.value)}
                  />
                </label>
              ))}
              <label className="stack short">
                <span>{t.unit}</span>
                <input value={form[name].unit} onChange={(e) => setAxis(name, 'unit', e.target.value)} />
              </label>
              {[
                ['min', t.from],
                ['max', t.to],
                ['tick_step', t.step],
              ].map(([key, text]) => (
                <label key={key} className="stack short">
                  <span>{text}</span>
                  <input inputMode="decimal" value={form[name][key]} onChange={(e) => setAxis(name, key, e.target.value)} />
                </label>
              ))}
            </fieldset>
          ))}

          <h3>{t.readings}</h3>
          <table className="readings">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">x ({form.x.unit || t.noUnit})</th>
                <th scope="col">y ({form.y.unit || t.noUnit})</th>
                <th scope="col">{t.check}</th>
                <th scope="col">
                  <span className="sr-only">{t.remove}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {form.points.map((p, i) => (
                <tr key={i} className={flagsFor(i).length ? 'flagged' : undefined}>
                  <th scope="row">{i + 1}</th>
                  <td>
                    <input
                      aria-label={t.readingInput(i + 1, 'x')}
                      inputMode="decimal"
                      value={p.x}
                      onChange={(e) => setPoint(i, 'x', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={t.readingInput(i + 1, 'y')}
                      inputMode="decimal"
                      value={p.y}
                      onChange={(e) => setPoint(i, 'y', e.target.value)}
                    />
                  </td>
                  <td>
                    {flagsFor(i).map((w, k) => (
                      <div key={k} className="flag">
                        <span>{teacherMessage(w.message, lang)}</span>
                        {w.suggestion !== null && w.suggestion !== undefined && (
                          <button type="button" className="small" onClick={() => setForm(applySuggestion(form, w))}>
                            {t.use(w.suggestion)}
                          </button>
                        )}
                      </div>
                    ))}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="small"
                      aria-label={t.removeReading(i + 1)}
                      disabled={form.points.length <= 2}
                      onClick={() => set('points', form.points.filter((_, k) => k !== i))}
                    >
                      {t.remove}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" onClick={() => set('points', [...form.points, { x: '', y: '' }])}>
            {t.addReading}
          </button>
          {dirty && <p className="hint">{t.checksOld}</p>}
        </fieldset>
      </div>

      <section className="card preview" aria-labelledby="preview-title">
        <h3 id="preview-title">{t.previewTitle}</h3>
        {preview ? (
          <>
            <GraphPicture
              graph={preview}
              lang={lang}
              label={t.previewLabel}
              index={-1}
              playheadX={null}
              mark={NO_MARK}
            />
            <button type="button" onClick={listen}>
              {listening ? t.stop : t.listen}
            </button>
          </>
        ) : (
          <p>{t.previewMissing}</p>
        )}
      </section>

      <section className="card lock" aria-labelledby="lock-title">
        <h3 id="lock-title">{locked ? t.locked : t.saveAndLock}</h3>
        {locked ? (
          <>
            <p>{t.lockedHelp(teacherDate(record.locked_at, lang))}</p>
            <button type="button" disabled={busy} onClick={() => run(() => api.unlock(id, record.revision), 'unlockDone')}>
              {t.unlock}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="primary" disabled={busy || !dirty} onClick={save}>
              {t.save}
            </button>
            {blockers.length > 0 && (
              <div className="notice error">
                <h4>{t.beforeLock}</h4>
                <ul>
                  {blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            )}
            <label className="confirm">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>{t.confirm}</span>
            </label>
            <button
              type="button"
              className="primary"
              disabled={!canLock || busy}
              onClick={() => run(() => api.lock(id, record.revision), 'lockDone')}
            >
              {t.lock}
            </button>
          </>
        )}
        <p role="status" className="form-ok">
          {notice && t[notice]}
        </p>
        <p role="alert" className="form-error">
          {teacherMessage(error, lang)}
        </p>
        {conflict && <button type="button" disabled={busy} onClick={() => window.location.reload()}>{t.reloadReview}</button>}
      </section>
    </div>
  )
}
