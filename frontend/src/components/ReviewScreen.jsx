import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { api } from '../lib/api.js'
import { AudioEngine } from '../lib/audioEngine.js'
import { applyFills, fillJobs, hasAuto, runJobs } from '../lib/fillLanguages.js'
import { applySuggestion, formToEdit, previewGraph, recordToForm, sameForm } from '../lib/review.js'
import { withFrequencies } from '../lib/sonify.js'
import { IMAGE_CHECK, OVERLAY, TEACHER, graphTitle, teacherDate, teacherMessage } from '../lib/teacherWords.js'
import { LANGUAGES } from '../lib/words.js'
import PhotoOverlay from './PhotoOverlay.jsx'

const SAVE_WAITS = 8000 // ms: saving waits this long for a translation, then goes on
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
  const [textLang, setTextLang] = useState(lang) // whose title, question and names are shown
  const [pageLang, setPageLang] = useState(lang)
  if (pageLang !== lang) {
    setPageLang(lang)
    setTextLang(lang) // the text follows the page's language
  }
  const [auto, setAuto] = useState({}) // the texts this page filled in, see fillLanguages.js
  const [fillState, setFillState] = useState(null) // the name of a message in TEACHER
  const latest = useRef({ form: null, auto: {}, fills: 0 }) // what a finished translation is put into
  const [selected, setSelected] = useState(null)
  const rows = useRef([])
  const confirmRef = useRef(null)

  function change(update) {
    latest.current.form = update(latest.current.form)
    setForm(latest.current.form)
  }

  function show(r) {
    const f = recordToForm(r)
    setSelected(null)
    setRecord(r)
    change(() => f)
    setSaved(f)
  }

  // Fills the empty languages from the one the teacher typed. `quiet`: the page
  // just opened, so a translator that needs a click first is not an error yet.
  async function fill(prefer, quiet = false) {
    const now = latest.current
    const jobs = fillJobs(now.form, now.auto, prefer)
    if (jobs.length === 0) return
    now.fills += 1
    const mine = now.fills
    if (!quiet) setFillState('filling')
    // One at a time, so a finished text does not wait for a slow language pack
    const failures = await Promise.all(
      jobs.map(async (job) => {
        const { done, failed } = await runJobs([job], () => setFillState('fillDownloading'))
        const next = applyFills(now.form, now.auto, done)
        now.auto = next.auto
        setAuto(next.auto)
        change(() => next.form)
        return failed
      }),
    )
    if (mine !== now.fills) return // a newer one is running and will report
    if (failures.some(Boolean)) setFillState(quiet ? null : 'fillFailed')
    else setFillState('filled')
  }

  useEffect(() => {
    api.graph(id).then((r) => {
      show(r)
      if (r.table && !['LOCKED', 'UNSUPPORTED'].includes(r.status)) fill('en', true)
    }, (e) => setError(e.message))
    return () => engine.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once for each graph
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
        <DeleteGraph id={id} revision={record.revision} lang={lang} />
      </div>
    )
  }
  const locked = record.status === 'LOCKED'
  const dirty = !sameForm(form, saved)
  // Automatic translations can mark a form dirty without moving a marker.
  const gridChanged = JSON.stringify(form.points) !== JSON.stringify(saved.points) || ['x', 'y'].some(axis =>
    ['min', 'max', 'tick_step'].some(key => form[axis][key] !== saved[axis][key]))
  const image = record.image_check
  const words = IMAGE_CHECK[lang]
  const manualReview = !locked && record.table && (record.status === 'REVIEW_REQUIRED' || !image || conflict)
  const unmatched = new Set(gridChanged ? [] : image?.unmatched_rows)
  const general = record.warnings.filter((w) => w.point === null)
  const flagsFor = (i) => record.warnings.filter((w) => w.point === i + 1)
  const blockers = [
    ...(record.table ? record.problems.map((p) => teacherMessage(p, lang)) : [t.noTable]),
    ...(!saved.question.trim() ? [t.noQuestion] : []),
    ...(dirty ? [t.unsaved] : manualReview ? [words.save] : []),
  ]
  const canLock = !locked && record.status === 'NEEDS_REVIEW' && blockers.length === 0
  const next = dirty
    ? t.unsaved
    : blockers.length > 0
      ? t.toFix(blockers.length)
      : confirmed
        ? t.readyToLock
        : t.tickNext

  const text = TEXT_LANGUAGES.find((l) => l.code === textLang)
  const incomplete = ({ end }) =>
    [form[`title${end}`], form[`question${end}`], form.x[`label${end}`], form.y[`label${end}`]].some((v) => !v.trim())

  const set = (key, value) => change((f) => ({ ...f, [key]: value }))
  const setAxis = (name, key, value) => change((f) => ({ ...f, [name]: { ...f[name], [key]: value } }))
  const setPoint = (i, key, value) =>
    change((f) => ({ ...f, points: f.points.map((p, k) => (k === i ? { ...p, [key]: value } : p)) }))

  function editReading(i) {
    setSelected(i)
    const row = rows.current[i]
    const target = row.querySelector('input:enabled') ?? row
    target.focus({ preventScroll: true })
    row.scrollIntoView?.({ block: 'center' })
  }

  async function run(action, done) {
    engine.stop()
    setListening(false)
    setBusy(true)
    setError('')
    setNotice(null)
    try {
      const result = await action()
      show(result)
      setFillState(null)
      setConflict(false)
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

  async function save() {
    // The teacher may press Save while the other languages are still being filled in
    setBusy(true)
    await Promise.race([fill(textLang), new Promise((resolve) => setTimeout(resolve, SAVE_WAITS))])
    setBusy(false)
    const { edit, errors } = formToEdit(latest.current.form)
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
            <Icon name="readAgain" />{busy ? t.readingGraph : t.readAgain}
          </button>
        </div>
      )}

      <div className="review-grid">
        <PhotoOverlay key={id} corrected={record.perspective_corrected} src={api.imageUrl(id)} lang={lang} form={form} image={image}
          dirty={gridChanged} selected={selected} select={setSelected} edit={editReading} unmatched={unmatched} />

        <div className="review-form">
          {record.table && gridChanged && <section className="notice warn" role="status">
            <h3>{t.unsaved}</h3>
            <p>{t.checksOld} {words.verify}</p>
          </section>}
          {record.table && !gridChanged && (
            <section className={image?.state === 'aligned' ? 'notice' : 'notice warn'} role="status">
              <h3>{words[image?.state ?? 'unverified']}</h3>
              <p>{image?.reason === 'markers'
                ? words.markers(form.points.length - unmatched.size, form.points.length, image.extra_markers)
                : words[image?.reason ?? 'unavailable']} {words.verify}</p>
            </section>
          )}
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

          <h3 id="language-title">{t.textLanguage}</h3>
          {/* Outside the fieldset, so a locked graph can still be read in every language */}
          <div className="text-languages" role="group" aria-labelledby="language-title">
            {TEXT_LANGUAGES.map((l) => (
              <button key={l.code} type="button" aria-pressed={textLang === l.code} onClick={() => {
                if (!locked) fill(textLang)
                setTextLang(l.code)
              }}>
                <span lang={l.code}>{LANGUAGES.find((x) => x.code === l.code).name}</span>
                {incomplete(l) ? (
                  <small>{t.incomplete}</small>
                ) : (
                  !locked && hasAuto(form, auto, l.code) && <small>{t.filledTab}</small>
                )}
              </button>
            ))}
          </div>
          <h3 id="words-title">{t.words}</h3>
          {!locked && (
            <p role="status" className={fillState ? 'notice fill-status' : 'fill-status'}>
              {fillState && t[fillState]}
            </p>
          )}
          <fieldset
            className="plain"
            disabled={locked || busy}
            aria-labelledby="words-title"
            onBlur={() => fill(textLang)}
          >
            <label className="stack">
              <span>{t[text.title]}</span>
              <input
                lang={text.code}
                value={form[`title${text.end}`]}
                onChange={(e) => set(`title${text.end}`, e.target.value)}
              />
            </label>
            <label className="stack">
              <span>{t[text.question]}</span>
              <textarea
                lang={text.code}
                rows={2}
                maxLength={500}
                value={form[`question${text.end}`]}
                onChange={(e) => set(`question${text.end}`, e.target.value)}
              />
            </label>
            <div className="pair">
              {['x', 'y'].map((name) => (
                <label key={name} className="stack">
                  <span>
                    {name === 'x' ? t.xAxis : t.yAxis}: {t[text.label]}
                  </span>
                  <input
                    lang={text.code}
                    value={form[name][`label${text.end}`]}
                    onChange={(e) => setAxis(name, `label${text.end}`, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <p className="hint">{t.otherLanguagesHelp}</p>
          </fieldset>

          <fieldset className="plain" disabled={locked || busy}>
            <legend className="sr-only">{t.tableLegend}</legend>
            <h3>{t.axes}</h3>
            {['x', 'y'].map((name) => (
              <fieldset key={name} className="axis-row">
                <legend>{name === 'x' ? t.xAxis : t.yAxis}</legend>
                <label className="stack">
                  <span>{t.unit}</span>
                  <input value={form[name].unit} onChange={(e) => setAxis(name, 'unit', e.target.value)} />
                </label>
                {[
                  ['min', t.from],
                  ['max', t.to],
                  ['tick_step', t.step],
                ].map(([key, text]) => (
                  <label key={key} className="stack">
                    <span>{text}</span>
                    <input inputMode="decimal" value={form[name][key]} onChange={(e) => setAxis(name, key, e.target.value)} />
                  </label>
                ))}
              </fieldset>
            ))}

            <h3>{t.readings}</h3>
            <table className="readings" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader">#</th>
                  <th role="columnheader">x ({form.x.unit || t.noUnit})</th>
                  <th role="columnheader">y ({form.y.unit || t.noUnit})</th>
                  <th role="columnheader">{t.check}</th>
                  <th role="columnheader">
                    <span className="sr-only">{t.remove}</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {form.points.map((p, i) => (
                  <tr key={i} role="row" ref={row => { rows.current[i] = row }} tabIndex={-1}
                    aria-current={selected === i ? 'true' : undefined}
                    onFocus={() => setSelected(i)} onClick={() => setSelected(i)}
                    className={flagsFor(i).length || unmatched.has(i + 1) ? 'flagged' : undefined}>
                    <th role="rowheader">
                      <button type="button" className="locate-reading" aria-label={`${OVERLAY[lang].jump} ${i + 1}`}
                        onClick={() => {
                          const target = document.getElementById('projection-' + i) ?? document.querySelector('.photo.compare')
                          target.focus({ preventScroll: true })
                          target.scrollIntoView?.({ block: 'center' })
                        }}>{i + 1}</button>
                    </th>
                    <td role="cell">
                      <input
                        aria-label={t.readingInput(i + 1, 'x')}
                        inputMode="decimal"
                        value={p.x}
                        onChange={(e) => setPoint(i, 'x', e.target.value)}
                      />
                    </td>
                    <td role="cell">
                      <input
                        aria-label={t.readingInput(i + 1, 'y')}
                        inputMode="decimal"
                        value={p.y}
                        onChange={(e) => setPoint(i, 'y', e.target.value)}
                      />
                    </td>
                    <td role="cell">
                      {unmatched.has(i + 1) && <div className="flag">{words.row}</div>}
                      {flagsFor(i).map((w, k) => (
                        <div key={k} className="flag">
                          <span>{teacherMessage(w.message, lang)}</span>
                          {w.suggestion !== null && w.suggestion !== undefined && (
                            <button type="button" className="small" onClick={() => change((f) => applySuggestion(f, w))}>
                              {t.use(w.suggestion)}
                            </button>
                          )}
                        </div>
                      ))}
                    </td>
                    <td role="cell">
                      <button
                        type="button"
                        className="small"
                        aria-label={t.removeReading(i + 1)}
                        disabled={form.points.length <= 2}
                        onClick={event => {
                          event.stopPropagation()
                          setSelected(null)
                          set('points', form.points.filter((_, k) => k !== i))
                        }}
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
      </div>

      <section className="card lock" aria-labelledby="lock-title">
        <h3 id="lock-title">{locked ? t.locked : t.saveAndLock}</h3>
        {preview && (
          <button type="button" onClick={listen}>
            {listening ? t.stop : t.listenAsStudents}
          </button>
        )}
        {locked ? (
          <p>{t.lockedHelp(teacherDate(record.locked_at, lang))}</p>
        ) : (
          <>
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
              <input ref={confirmRef} type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>{t.confirm}</span>
            </label>
          </>
        )}
      </section>

      {/* Always in view: what is saved, what comes next, and the buttons for it */}
      <div className="action-bar">
        <div className="action-text">
          <p role="alert" className="form-error">
            {teacherMessage(error, lang)}
          </p>
          {conflict && (
            <button type="button" disabled={busy} onClick={() => window.location.reload()}>
              {t.reloadReview}
            </button>
          )}
          <p role="status">
            {notice && !dirty && <strong className="form-ok">{t[notice]}</strong>} {!locked && next}
          </p>
        </div>
        {locked ? (
          <button type="button" disabled={busy} onClick={() => run(() => api.unlock(id, record.revision), 'unlockDone')}>
            <Icon name="unlock" />{t.unlock}
          </button>
        ) : (
          <>
            <button type="button" className={dirty || manualReview ? 'primary' : undefined} disabled={busy || (!dirty && !manualReview)} onClick={save}>
              <Icon name="save" />{t.save}
            </button>
            <button
              type="button"
              className={canLock ? 'primary' : undefined}
              disabled={!canLock || busy}
              onClick={() => (confirmed ? run(() => api.lock(id, record.revision), 'lockDone') : confirmRef.current?.focus())}
            >
              <Icon name="lock" />{t.lock}
            </button>
          </>
        )}
      </div>

      {!locked && <DeleteGraph id={id} revision={record.revision} lang={lang} onConflict={() => setConflict(true)} />}
    </div>
  )
}

// For a wrong upload. It asks once more, because the photo cannot be brought back.
// In the list of graphs, `title` says which graph the button is for and
// `onDeleted` updates the list.
export function DeleteGraph({ id, revision, lang, title, onDeleted, onConflict }) {
  const t = TEACHER[lang]
  const [asking, setAsking] = useState(null) // null until the teacher first asks
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const done = () => (onDeleted ? onDeleted() : (window.location.hash = '#/teacher'))

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await api.deleteGraph(id, revision)
      done()
    } catch (e) {
      if (e.status === 404) return done() // already deleted, for example in another tab
      if (e.status === 409) onConflict?.()
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="delete-graph">
      {asking ? (
        <>
          <p role="alert">{t.deleteGraphHelp}</p>
          <div className="row-buttons">
            <button type="button" autoFocus onClick={() => setAsking(false)}>
              {t.deleteGraphNo}
            </button>
            <button type="button" className="danger" disabled={busy} onClick={remove}>
              {t.deleteGraphYes}
            </button>
          </div>
        </>
      ) : (
        // After "Keep it" the keyboard goes back to this button.
        <button
          type="button"
          className="danger"
          autoFocus={asking === false}
          aria-label={title && t.deleteOne(title)}
          onClick={() => setAsking(true)}
        >
          {title ? t.deleteShort : <><Icon name="delete" />{t.deleteGraph}</>}
        </button>
      )}
      <p role="alert" className="form-error">
        {teacherMessage(error, lang)}
      </p>
    </div>
  )
}
