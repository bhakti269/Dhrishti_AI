import { describe, expect, it } from 'vitest'
import { keepInside, loadPlace, savePlace, settle } from './place.js'

const button = { width: 200, height: 70 }
const page = { width: 1000, height: 800 }
const box = (value = null) => ({ getItem: () => value, setItem: (_, v) => (value = v) })

describe('the place of the assistant button', () => {
  it('settles on the nearer side, at the height where it was dropped', () => {
    expect(settle({ left: 100, top: 300 }, button, page)).toEqual({ side: 'left', bottom: 430 })
    expect(settle({ left: 600, top: 722 }, button, page)).toEqual({ side: 'right', bottom: 8 })
  })

  it('stays inside the window while it is dragged', () => {
    expect(keepInside({ left: -50, top: -50 }, button, page)).toEqual({ left: 8, top: 8 })
    expect(keepInside({ left: 5000, top: 5000 }, button, page)).toEqual({ left: 792, top: 722 })
  })

  it('is remembered, and ignores a broken saved value', () => {
    const storage = box()
    expect(loadPlace(storage)).toEqual({ side: 'right', bottom: 22 })
    savePlace({ side: 'left', bottom: 300 }, storage)
    expect(loadPlace(storage)).toEqual({ side: 'left', bottom: 300 })
    expect(loadPlace(box('nonsense'))).toEqual({ side: 'right', bottom: 22 })
    expect(loadPlace(box('{"side":"left","bottom":-900}'))).toEqual({ side: 'right', bottom: 22 })
  })
})
