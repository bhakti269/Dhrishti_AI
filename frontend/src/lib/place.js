// Where the assistant's button is: on the left or right side, and how far
// above the bottom of the window. Students can drag it off what it covers.
const KEY = 'drishti-assistant-place'
const START = { side: 'right', bottom: 22 }
const EDGE = 8 // it never goes closer to the window's edge than this

export function loadPlace(storage) {
  try {
    const { side, bottom } = JSON.parse((storage ?? globalThis.localStorage).getItem(KEY))
    if (['left', 'right'].includes(side) && Number.isFinite(bottom) && bottom >= EDGE) return { side, bottom }
  } catch {
    // Nothing saved yet, or no storage.
  }
  return START
}

export function savePlace(place, storage) {
  try {
    ;(storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(place))
  } catch {
    // The place still holds until the page is closed.
  }
}

const between = (value, low, high) => Math.max(low, Math.min(value, high))

// The button's left and top while it is dragged, kept inside the window.
export function keepInside({ left, top }, button, page) {
  return {
    left: between(left, EDGE, page.width - button.width - EDGE),
    top: between(top, EDGE, page.height - button.height - EDGE),
  }
}

// Let go: it settles on the nearer side, at the same height.
export function settle({ left, top }, button, page) {
  return {
    side: left + button.width / 2 < page.width / 2 ? 'left' : 'right',
    bottom: Math.round(Math.max(EDGE, page.height - top - button.height)),
  }
}
