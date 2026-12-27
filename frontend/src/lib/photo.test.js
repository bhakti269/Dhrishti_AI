// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_SIDE, canOpenCamera, fileSize, fitSize, openCamera, preparePhoto, snapshot } from './photo.js'

const KB = 1024
const MB = 1024 * KB

// jsdom opens no pictures and draws nothing, so this test gives the size the
// "photo" has and looks at what the code asked the canvas to do.
function pretendPhoto({ width, height, opens = true }) {
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = width
      naturalHeight = height
      set src(_) {
        queueMicrotask(() => (opens ? this.onload() : this.onerror()))
      }
    },
  )
}

const file = (type, bytes, name = 'IMG_0001') => new File([new Uint8Array(bytes)], name, { type })

let drawn // the size of every canvas drawn on, in order
beforeEach(() => {
  drawn = []
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return { fillRect: () => {}, drawImage: () => drawn.push([this.width, this.height]) }
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) =>
    done(new Blob([new Uint8Array(300 * KB)], { type })),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the size a photo is sent at', () => {
  it('keeps the shape and never makes a photo bigger', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitSize(3000, 4000)).toEqual({ width: 1200, height: 1600 })
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitSize(9000, 10)).toEqual({ width: 1600, height: 2 })
  })

  it('is the size the backend works at', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    // A folder, not a URL: in jsdom this file's URL is a web address.
    const backend = readFileSync(resolve(import.meta.dirname, '../../../backend/app/images.py'), 'utf8')
    expect(backend).toContain(`MAX_SIDE = ${MAX_SIDE} `)
  })

  it('is said in words a teacher knows', () => {
    expect(fileSize(300 * KB)).toBe('300 KB')
    expect(fileSize(1.25 * MB)).toBe('1.3 MB')
    expect(fileSize(10)).toBe('1 KB')
  })
})

describe('the laptop camera', () => {
  afterEach(() => delete navigator.mediaDevices)

  it('is offered only where the browser has one to give', () => {
    expect(canOpenCamera()).toBe(false) // as on a phone over plain http
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true })
    expect(canOpenCamera()).toBe(true)
    openCamera()
    // The most detail the camera has: a graph's small numbers need it.
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } })
  })

  it('gives what it shows as a file, at the size the camera works at', async () => {
    const shot = await snapshot({ videoWidth: 1280, videoHeight: 720 })
    expect([shot.name, shot.type]).toEqual(['camera.png', 'image/png'])
    expect(drawn).toEqual([[1280, 720]])
  })

  it('takes no photo before the camera has started', async () => {
    await expect(snapshot({ videoWidth: 0, videoHeight: 0 })).rejects.toThrow('photoUnreadable')
    expect(drawn).toEqual([])
  })
})

describe('getting a photo ready', () => {
  it('shrinks a 12 megapixel phone photo to a small JPEG, in two steps', async () => {
    pretendPhoto({ width: 4000, height: 3000 })
    const ready = await preparePhoto(file('image/jpeg', 6 * MB))
    expect([ready.file.name, ready.file.type, ready.file.size]).toEqual(['graph.jpg', 'image/jpeg', 300 * KB])
    expect([ready.width, ready.height]).toEqual([1600, 1200])
    expect(drawn).toEqual([
      [3200, 2400],
      [1600, 1200],
    ])
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo')
  })

  it('shrinks a photo over the 10 MB limit instead of refusing it', async () => {
    pretendPhoto({ width: 8160, height: 6120 })
    const ready = await preparePhoto(file('image/jpeg', 14 * MB))
    expect(ready.file.size).toBeLessThan(MB)
  })

  it('sends a small scan exactly as it is', async () => {
    pretendPhoto({ width: 1200, height: 900 })
    const scan = file('image/png', 200 * KB, 'bus-a.png')
    expect((await preparePhoto(scan)).file).toBe(scan)
    expect(drawn).toEqual([])
  })

  it('makes a JPEG of a small picture the backend cannot open, or one with too many bytes', async () => {
    pretendPhoto({ width: 1200, height: 900 })
    expect((await preparePhoto(file('image/heic', 200 * KB))).file.type).toBe('image/jpeg')
    expect((await preparePhoto(file('image/png', 4 * MB))).file.type).toBe('image/jpeg')
    expect(drawn).toEqual([
      [1200, 900],
      [1200, 900],
    ])
  })

  it('says so when the browser cannot open the file', async () => {
    pretendPhoto({ width: 0, height: 0, opens: false })
    await expect(preparePhoto(file('application/pdf', 200 * KB))).rejects.toThrow('photoUnreadable')
    expect(URL.revokeObjectURL).toHaveBeenCalled()
  })

  it('says so when the phone cannot make the smaller photo', async () => {
    pretendPhoto({ width: 4000, height: 3000 })
    HTMLCanvasElement.prototype.toBlob.mockImplementation((done) => done(null))
    await expect(preparePhoto(file('image/jpeg', 6 * MB))).rejects.toThrow('photoUnreadable')
  })
})
