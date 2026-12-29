import { useEffect, useRef, useState } from 'react'
import { detectedCorners, projector, validCorners } from '../lib/photoProjection.js'
import { OVERLAY, TEACHER } from '../lib/teacherWords.js'
import './PhotoOverlay.css'

export default function PhotoOverlay({ src, corrected, lang, form, image, dirty, selected, select, edit, unmatched }) {
  const w = OVERLAY[lang]
  const t = TEACHER[lang]
  const [[width, height], setSize] = useState([0, 0])
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [before, setBefore] = useState(false)
  const [visible, setVisible] = useState(true)
  const [manual, setManual] = useState(null)
  const [anchors, setAnchors] = useState(null)
  const [cursor, setCursor] = useState([0, 0])
  const [invalid, setInvalid] = useState(false)
  const viewport = useRef(null)
  const picker = useRef(null)
  const corners = manual ?? detectedCorners(image, width, height)
  const project = projector(corners, form)
  const positions = form.points.map(p => project?.(p))
  const skipped = positions.flatMap((p, i) => p ? [] : [i + 1])
  const position = ([x, y]) => ({ left: x / width * 100 + '%', top: y / height * 100 + '%' })
  const picking = anchors !== null
  const shown = !before && visible && !picking && project
  const [x, y] = (picking ? cursor : positions[selected]) ?? []
  const step = picking && `${anchors.length + 1}/4 · ${w.corners[anchors.length]}`

  useEffect(() => {
    if (picking) picker.current.focus()
  }, [picking])

  // Pan inside the photo without taking focus away from the editable table.
  useEffect(() => {
    const box = viewport.current
    if (before || x == null || !width || !box) return
    // A focused marker must stay under the pointer until click fires.
    if (!picking && box.contains(document.activeElement)) return
    const plane = box.firstElementChild
    const px = x / width * plane.clientWidth
    const py = y / height * plane.clientHeight
    if (px < box.scrollLeft + 20 || px > box.scrollLeft + box.clientWidth - 20)
      box.scrollLeft = px - box.clientWidth / 2
    if (py < box.scrollTop + 20 || py > box.scrollTop + box.clientHeight - 20)
      box.scrollTop = py - box.clientHeight / 2
  }, [x, y, width, height, zoom, picking, before])

  function place(point) {
    const next = [...anchors, point]
    if (next.length === 4 && !validCorners(next, width, height)) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    if (next.length < 4) {
      setCursor(point)
      setAnchors(next)
    } else {
      setManual(next)
      setAnchors(null)
      setVisible(true)
    }
  }

  function move(event) {
    const arrows = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
    if (event.key === 'Escape') return setAnchors(null)
    if (!arrows[event.key]) return
    event.preventDefault()
    const delta = event.shiftKey ? 10 : 1
    setCursor(cursor.map((n, i) => Math.max(0, Math.min(i ? height : width, n + arrows[event.key][i] * delta))))
  }

  return (
    <figure className="photo compare" tabIndex={-1}>
      <div className="photo-tools">
        <strong>{w.title}</strong>
        {width > 0 && <select aria-label={w.zoom} value={zoom} onChange={e => setZoom(Number(e.target.value))}>
          {[1, 1.5, 2, 3, 4].map(z => <option key={z} value={z}>{z * 100}%</option>)}
        </select>}
        {!before && project && !picking && <button type="button" className="small" onClick={() => setVisible(!visible)}>
          {visible ? w.hide : w.show}
        </button>}
      </div>
      {corrected && !picking && <div className="photo-tools correction">
        <strong role="status">{before ? w.before : w.corrected}</strong>
        <button type="button" className="small" onClick={() => setBefore(!before)}>
          {before ? w.showCorrected : w.showBefore}
        </button>
      </div>}
      {picking && <p className="corner-guide">{w.guide} <strong role="status">{step}</strong></p>}
      <div className="photo-window" ref={viewport}>
        <div className="photo-plane" style={{
          width: zoom * 100 + '%', maxWidth: height ? (48 * zoom * width / height) + 'vh' : undefined,
        }}>
          <img key={before ? 'before' : 'corrected'} src={before ? src + '?before=true' : src}
            alt={before ? w.before : t.photoAlt} draggable={false}
            onLoad={e => { setSize([e.target.naturalWidth, e.target.naturalHeight]); setFailed(false) }}
            onError={() => { setFailed(true); setSize([0, 0]); setManual(null); setAnchors(null) }} />
          {picking && <button type="button" className="corner-picker" aria-label={step} ref={picker}
            onKeyDown={move} onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect()
              place(e.detail === 0 ? cursor : [(e.clientX-rect.left)*width/rect.width, (e.clientY-rect.top)*height/rect.height])
            }}>
            {anchors.map((p,i) => <span className="anchor-dot" key={i} style={position(p)}>{i+1}</span>)}
            <span className="anchor-cursor" style={position(cursor)} aria-hidden="true">+</span>
          </button>}
          {shown && <>
            <svg className="plot-guide" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <polygon points={corners.map(p => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />
            </svg>
            {image?.markers?.map((p, i) => <span aria-hidden="true" key={i} className="photo-dot" style={position(p)} />)}
            {positions.map((p, i) => {
              if (!p) return null
              const warning = !manual && unmatched.has(i + 1)
              const label = `${w.proposed} ${i+1} · x ${form.points[i].x}, y ${form.points[i].y}${warning ? ' · ' + w.mismatch : ''}`
              return <button key={i} type="button" id={`projection-${i}`} aria-label={label} title={label}
                className="table-dot" style={position(p)} aria-current={selected === i ? 'true' : undefined}
                data-warning={warning} data-edge={p[0] > width * .92} data-low={p[1] < height * .12}
                onFocus={() => select(i)} onClick={() => edit(i)}>
                <span>{warning && '!'}{i+1}</span>
              </button>
            })}
          </>}
        </div>
      </div>
      <figcaption>
        {failed && <p role="alert">{w.failed}</p>}
        {width > 0 && !before && (picking ? <>
          {invalid && <p role="alert">{w.invalid}</p>}
          <div className="photo-tools">
            <button type="button" disabled={!anchors.length} onClick={() => {
              setInvalid(false); setAnchors(anchors.slice(0,-1)); picker.current.focus()
            }}>{w.undo}</button>
            <button type="button" onClick={() => setAnchors(null)}>{w.cancel}</button>
          </div>
        </> : <>
          {shown && <div className="photo-key">
            <span>◎ {w.proposed}</span>
            {!!image?.markers?.length && <span>◇ {w.observed}</span>}
            {!manual && !!unmatched.size && <span>! {w.mismatch}</span>}
          </div>}
          <div className="photo-tools">
            <strong>{manual ? w.manual : corners ? w.auto : w.fallback}</strong>
            <button type="button" className="small" onClick={() => {
              setInvalid(false); setCursor([Math.round(width/2), Math.round(height/2)]); setAnchors([])
            }}>{w.calibrate}</button>
            {manual && <button type="button" className="small" onClick={() => setManual(null)}>{w.reset}</button>}
          </div>
          {corners && !project && <p>{w.range}</p>}
          {shown && skipped.length > 0 && <p>{w.missing} — {skipped.join(', ')}</p>}
          {manual ? w.draft : dirty ? t.checksOld : t.photoCaption}
        </>)}
      </figcaption>
    </figure>
  )
}
