import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { CAPTURE, teacherMessage } from '../lib/teacherWords.js'
import './Capture.css'

export function Capture({ file, crop, change, result, setResult, lang, busy }) {
  const t = CAPTURE[lang]
  const [url, setUrl] = useState('')
  const drag = useRef(null)
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const data = await api.checkCapture(file, crop, controller.signal)
        if (!controller.signal.aborted) setResult({ ...data, confirmed:false })
      } catch (err) {
        if (!controller.signal.aborted) setResult({error:err.message})
      }
    }, 400)
    return () => { clearTimeout(timer); controller.abort() }
  }, [file, crop, setResult])
  function position(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    return [(e.clientX-rect.left)/rect.width, (e.clientY-rect.top)/rect.height]
      .map(n => Math.min(100, Math.max(0, Math.round(n*100))))
  }
  function move(e) {
    if (!drag.current || busy) return
    const [x,y] = position(e)
    const [a,b] = drag.current
    if (Math.abs(x-a) >= 5 && Math.abs(y-b) >= 5) {
      change({left:Math.min(a,x), top:Math.min(b,y),right:Math.max(a,x),bottom:Math.max(b,y)})
    }
  }
  return <fieldset className="capture" disabled={busy}>
    <legend>{t.title}</legend>
    <p>{t.guide}</p>
    <div className="capture-layout">
      <div className="crop-image" onPointerDown={e => {
        if (busy || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = position(e)
      }} onPointerMove={move} onLostPointerCapture={() => { drag.current = null }}>
        {url && <img src={url} alt={t.alt} draggable={false} />}
        <div className="crop-box" style={{inset:crop.top+'% '+(100-crop.right)+'% '+(100-crop.bottom)+'% '+crop.left+'%'}} />
      </div>
      <div className="crop-tools">
        {['left','top','right','bottom'].map((edge,i) => <label key={edge}>
          <span>{t.edges[i]} <strong>{crop[edge]}%</strong></span>
          <input type="range" min={[0,0,crop.left+5,crop.top+5][i]} max={[crop.right-5,crop.bottom-5,100,100][i]}
            value={crop[edge]} aria-valuetext={crop[edge]+'%'} onChange={e => change({...crop,[edge]:Number(e.target.value)})} />
        </label>)}
        <button type="button" onClick={() => change({left:0,top:0,right:100,bottom:100})}>{t.reset}</button>
      </div>
    </div>
    <div role="status" className={'quality '+(result?.decision || '')}>
      {!result ? t.checking : result.error ? teacherMessage(result.error, lang) : <>
        <strong>{t[result.decision]}</strong> · {result.width} × {result.height} px
        {result.issues.map(issue => <p key={issue}>{t[issue]}</p>)}
        {result.convergence == null && result.decision !== 'retake' && <p>{t.unknown}</p>}
      </>}
    </div>
    {result?.error && <button type="button" onClick={() => change({...crop})}>{t.retry}</button>}
    {result?.decision === 'check' && <label className="choice"><input type="checkbox" checked={result.confirmed}
      onChange={e => setResult({...result,confirmed:e.target.checked})} />{t.confirm}</label>}
  </fieldset>
}
