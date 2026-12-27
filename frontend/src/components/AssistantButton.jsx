import { useRef, useState } from 'react'
import { keepInside, settle } from '../lib/place.js'

const SMALLEST_DRAG = 6 // pixels; a shaky tap is still a tap

const page = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight })

// The round button that opens the assistant. It can be dragged out of the way.
// Without dragging, the assistant's own panel has a button to change its side.
export default function AssistantButton({ place, onPlace, onOpen, picture, children }) {
  const start = useRef(null) // where the pointer went down, and where the button was
  const dragged = useRef(false)
  const [spot, setSpot] = useState(null) // { left, top } while it is dragged

  function spotFor(e) {
    const { x, y, box } = start.current
    return keepInside({ left: box.left + e.clientX - x, top: box.top + e.clientY - y }, box, page())
  }

  function down(e) {
    if (e.button !== 0) return
    dragged.current = false
    start.current = { x: e.clientX, y: e.clientY, box: e.currentTarget.getBoundingClientRect() }
    e.currentTarget.setPointerCapture(e.pointerId) // a quick drag is off the button at once
  }

  function move(e) {
    if (!start.current) return
    if (!dragged.current) {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < SMALLEST_DRAG) return
      dragged.current = true
    }
    setSpot(spotFor(e))
  }

  function up(e) {
    if (start.current && dragged.current) onPlace(settle(spotFor(e), start.current.box, page()))
    stop()
  }

  function stop() {
    start.current = null
    setSpot(null)
  }

  return (
    <button
      className={`primary launcher ${place.side}${spot ? ' dragging' : ''}`}
      style={spot ? { ...spot, right: 'auto', bottom: 'auto' } : { bottom: `min(${place.bottom}px, calc(100dvh - 90px))` }}
      aria-controls="assistant"
      aria-expanded={false}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={stop}
      // The browser also sends a click after a drag; a key press has detail 0.
      onClick={(e) => (e.detail === 0 || !dragged.current) && onOpen()}
    >
      <img src={picture} alt="" width="68" height="68" draggable={false} />
      {children}
    </button>
  )
}
