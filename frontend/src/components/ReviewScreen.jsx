import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { AudioEngine } from '../lib/audioEngine.js'
import { STATUS_TEXT, applySuggestion, formToEdit, previewGraph, recordToForm, sameForm } from '../lib/review.js'
import { withFrequencies } from '../lib/sonify.js'
import GraphPicture from './GraphPicture.jsx'

const NO_MARK = { start: null, end: null }

// The photo next to the table the AI read. The teacher corrects it, saves
// (the backend checks it again), and locks it. Only locked graphs reach students.
export default function ReviewScreen({ id }) {
  const [record, setRecord] = useState(null)
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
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
    return error ? <p role="alert" className="notice error">{error}</p> : <p>Loading…</p>
  }

  const locked = record.status === 'LOCKED'
  const dirty = !sameForm(form, saved)
  const general = record.warnings.filter((w) => w.point === null)
  const flagsFor = (i) => record.warnings.filter((w) => w.point === i + 1)
  const blockers = [
    ...(record.table ? record.problems : ['There is no table yet. Type the readings in and save.']),
    ...(!saved.question.trim() ? ['Add the question for your students and save.'] : []),
    ...(dirty ? ['You have unsaved changes. Save them first.'] : []),
  ]
  const canLock = !locked && record.status === 'NEEDS_REVIEW' && blockers.length === 0 && confirmed

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const setAxis = (name, key, value) => setForm((f) => ({ ...f, [name]: { ...f[name], [key]: value } }))
  const setPoint = (i, key, value) =>
    setForm((f) => ({ ...f, points: f.points.map((p, k) => (k === i ? { ...p, [key]: value } : p)) }))

  async function run(action, message) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      show(await action())
      setNotice(message)
      setConfirmed(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function save() {
    const { edit, errors } = formToEdit(form)
    if (errors.length) {
      setNotice('')
      setError(errors.join(' '))
      return
    }
    run(() => api.save(id, edit), 'Saved and checked again.')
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
        <a href="#/teacher">← All graphs</a>
      </p>
      <h2>
        Review: {record.table?.title || 'Untitled graph'}{' '}
        <span className={`badge ${record.status}`}>{STATUS_TEXT[record.status] ?? record.status}</span>
      </h2>
      <p className="hint">
        {record.extractor === 'mock' ? 'Demo sample table (not AI-extracted from this image)' : `Read by ${record.extractor}`}.
        {' '}Uploaded {new Date(record.created_at).toLocaleString()}.
      </p>
      {record.error && (
        <div className="notice error">
          <p>The AI could not read this image: {record.error}</p>
          <p>This often happens when Gemini is busy. Try again in a minute, or type the table in by hand.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => api.readAgain(id), 'Read again. Please check the table.')}
          >
            {busy ? 'Reading the graph…' : 'Try reading again'}
          </button>
        </div>
      )}

      <div className="review-grid">
        <figure className="photo">
          <img src={api.imageUrl(id)} alt="The uploaded graph, after straightening and contrast clean-up" />
          <figcaption>Compare every reading with this photo.</figcaption>
        </figure>

        <fieldset className="review-form" disabled={locked || busy}>
          <legend className="sr-only">The graph table</legend>

          {general.length > 0 && (
            <div className="notice warn">
              <h3>Please check</h3>
              <ul>
                {general.map((w, k) => (
                  <li key={k}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          <h3>Title and question</h3>
          <div className="pair">
            <label className="stack">
              <span>Title (English)</span>
              <input value={form.title} onChange={(e) => set('title', e.target.value)} />
            </label>
            <label className="stack">
              <span>Title (Hindi)</span>
              <input lang="hi" value={form.title_hi} onChange={(e) => set('title_hi', e.target.value)} />
            </label>
            <label className="stack">
              <span>Question (English)</span>
              <textarea rows={3} maxLength={500} value={form.question} onChange={(e) => set('question', e.target.value)} />
            </label>
            <label className="stack">
              <span>Question (Hindi)</span>
              <textarea
                lang="hi"
                rows={3}
                maxLength={500}
                value={form.question_hi}
                onChange={(e) => set('question_hi', e.target.value)}
              />
            </label>
          </div>
          <p className="hint">Leave Hindi empty to use English for now.</p>

          <h3>Axes</h3>
          {['x', 'y'].map((name) => (
            <fieldset key={name} className="axis-row">
              <legend>{name === 'x' ? 'Across (x axis)' : 'Up (y axis)'}</legend>
              <label className="stack">
                <span>Label</span>
                <input value={form[name].label} onChange={(e) => setAxis(name, 'label', e.target.value)} />
              </label>
              <label className="stack">
                <span>Label (Hindi)</span>
                <input lang="hi" value={form[name].label_hi} onChange={(e) => setAxis(name, 'label_hi', e.target.value)} />
              </label>
              <label className="stack short">
                <span>Unit</span>
                <input value={form[name].unit} onChange={(e) => setAxis(name, 'unit', e.target.value)} />
              </label>
              {[
                ['min', 'From'],
                ['max', 'To'],
                ['tick_step', 'Step'],
              ].map(([key, text]) => (
                <label key={key} className="stack short">
                  <span>{text}</span>
                  <input inputMode="decimal" value={form[name][key]} onChange={(e) => setAxis(name, key, e.target.value)} />
                </label>
              ))}
            </fieldset>
          ))}

          <h3>Readings</h3>
          <table className="readings">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">x ({form.x.unit || 'no unit'})</th>
                <th scope="col">y ({form.y.unit || 'no unit'})</th>
                <th scope="col">Check</th>
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {form.points.map((p, i) => (
                <tr key={i} className={flagsFor(i).length ? 'flagged' : undefined}>
                  <th scope="row">{i + 1}</th>
                  <td>
                    <input
                      aria-label={`Reading ${i + 1}, x`}
                      inputMode="decimal"
                      value={p.x}
                      onChange={(e) => setPoint(i, 'x', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Reading ${i + 1}, y`}
                      inputMode="decimal"
                      value={p.y}
                      onChange={(e) => setPoint(i, 'y', e.target.value)}
                    />
                  </td>
                  <td>
                    {flagsFor(i).map((w, k) => (
                      <div key={k} className="flag">
                        <span>{w.message}</span>
                        {w.suggestion !== null && w.suggestion !== undefined && (
                          <button type="button" className="small" onClick={() => setForm(applySuggestion(form, w))}>
                            Use {w.suggestion}
                          </button>
                        )}
                      </div>
                    ))}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="small"
                      aria-label={`Remove reading ${i + 1}`}
                      disabled={form.points.length <= 2}
                      onClick={() => set('points', form.points.filter((_, k) => k !== i))}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" onClick={() => set('points', [...form.points, { x: '', y: '' }])}>
            Add reading
          </button>
          {dirty && <p className="hint">Checks above are from the last save. Save to check again.</p>}
        </fieldset>
      </div>

      <section className="card preview" aria-labelledby="preview-title">
        <h3 id="preview-title">What students will get</h3>
        {preview ? (
          <>
            <GraphPicture
              graph={preview}
              lang="en"
              label="Preview of the graph students will hear"
              index={-1}
              playheadX={null}
              mark={NO_MARK}
            />
            <button type="button" onClick={listen}>
              {listening ? 'Stop' : 'Listen'}
            </button>
          </>
        ) : (
          <p>The preview appears when every value is a number and time always goes forward.</p>
        )}
      </section>

      <section className="card lock" aria-labelledby="lock-title">
        <h3 id="lock-title">{locked ? 'Locked' : 'Save and lock'}</h3>
        {locked ? (
          <>
            <p>
              Locked {new Date(record.locked_at).toLocaleString()}. Students can hear this graph. To change it,
              unlock it first: students lose it until you lock it again.
            </p>
            <button type="button" disabled={busy} onClick={() => run(() => api.unlock(id), 'Unlocked. Students no longer get this graph.')}>
              Unlock to make changes
            </button>
          </>
        ) : (
          <>
            <button type="button" className="primary" disabled={busy || !dirty} onClick={save}>
              Save changes
            </button>
            {blockers.length > 0 && (
              <div className="notice error">
                <h4>Before you can lock</h4>
                <ul>
                  {blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            )}
            <label className="confirm">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>I compared every reading, both axes and the units with the photo.</span>
            </label>
            <button
              type="button"
              className="primary"
              disabled={!canLock || busy}
              onClick={() => run(() => api.lock(id), 'Locked. Students can now hear this graph.')}
            >
              Lock for students
            </button>
          </>
        )}
        <p role="status" className="form-ok">
          {notice}
        </p>
        <p role="alert" className="form-error">
          {error}
        </p>
      </section>
    </div>
  )
}
