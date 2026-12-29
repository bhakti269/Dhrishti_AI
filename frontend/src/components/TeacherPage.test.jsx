// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from '../lib/api.js'
import { preparePhoto, snapshot } from '../lib/photo.js'
import TeacherPage from './TeacherPage.jsx'

vi.mock('../lib/api.js', () => ({
  api: { health: vi.fn(), checkCapture: vi.fn(), graphs: vi.fn(), upload: vi.fn(), deleteGraph: vi.fn() },
}))
vi.mock('../lib/photo.js', async (original) => ({ ...(await original()), preparePhoto: vi.fn(), snapshot: vi.fn() }))

const small = new File([new Uint8Array(300 * 1024)], 'graph.jpg', { type: 'image/jpeg' })
let root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  api.health.mockResolvedValue({ extractor: 'mock' })
  api.checkCapture.mockResolvedValue({decision:'ready', issues:[], width:1600, height:1200, convergence:0})
  api.graphs.mockResolvedValue([])
  api.upload.mockResolvedValue({ id: 'abc123' })
  preparePhoto.mockResolvedValue({ file: small, width: 1600, height: 1200 })
})
afterEach(async () => {
  await act(async () => root.unmount())
  delete HTMLInputElement.prototype.capture
  delete navigator.mediaDevices
  document.body.innerHTML = ''
  window.location.hash = ''
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

// A phone's browser knows the capture attribute; a laptop's does not.
async function open({ phone, lang = 'en' }) {
  if (phone) HTMLInputElement.prototype.capture = ''
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<TeacherPage lang={lang} />))
}

const buttons = () => [...document.querySelectorAll('.photo-pick button')].map((b) => b.textContent)
const inputs = () => [...document.querySelectorAll('.photo-pick input[type=file]')]

async function choose(input, file) {
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
}

const send = () =>
  act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

it.each([
  ['en', ['Take a photo', 'Choose a photo']],
  ['hi', ['फ़ोटो लें', 'फ़ोटो चुनें']],
  ['kn', ['ಫೋಟೋ ತೆಗೆಯಿರಿ', 'ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ']],
])('on a phone offers the camera and the saved photos, in %s', async (lang, words) => {
  await open({ phone: true, lang })
  expect(buttons()).toEqual(words)
  const [camera, gallery] = inputs()
  // The camera opens straight away, on the side that faces the page.
  expect([camera.getAttribute('capture'), camera.accept]).toEqual(['environment', 'image/*'])
  expect([gallery.hasAttribute('capture'), gallery.accept]).toEqual([false, 'image/jpeg,image/png,image/webp'])

  const opened = []
  camera.click = () => opened.push('camera')
  gallery.click = () => opened.push('gallery')
  await act(async () => document.querySelectorAll('.photo-pick button').forEach((b) => b.click()))
  expect(opened).toEqual(['camera', 'gallery'])
})

// A laptop: no capture attribute, but the page may show the camera itself.
// `answer` is what the browser does when the page asks for the camera.
function laptopCamera(answer) {
  const track = { stop: vi.fn() }
  const stream = { getTracks: () => [track] }
  const getUserMedia = vi.fn(() => (answer ? Promise.reject(Object.assign(new Error(), { name: answer })) : Promise.resolve(stream)))
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  return { track, stream, getUserMedia }
}

const press = (words) =>
  act(async () => [...document.querySelectorAll('.photo-pick button')].find((b) => b.textContent === words).click())

it('on a laptop shows its camera on the page, takes the photo and switches the camera off', async () => {
  const { track, stream, getUserMedia } = laptopCamera()
  const frame = new File([new Uint8Array(900 * 1024)], 'camera.png', { type: 'image/png' })
  snapshot.mockResolvedValue(frame)
  await open({ phone: false })
  expect(buttons()).toEqual(['Take a photo', 'Choose a photo'])

  await press('Take a photo')
  expect(getUserMedia).toHaveBeenCalledWith({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } })
  const video = document.querySelector('.camera-live video')
  expect([video.srcObject, video.getAttribute('aria-label')]).toEqual([stream, 'What the camera sees now'])
  expect(buttons()).toEqual(['Take the photo now', 'Close the camera'])
  expect(document.activeElement.textContent).toBe('Take the photo now') // ready for Enter
  expect(track.stop).not.toHaveBeenCalled()

  await press('Take the photo now')
  expect(snapshot).toHaveBeenCalledWith(video)
  expect(preparePhoto).toHaveBeenCalledWith(frame)
  expect(track.stop).toHaveBeenCalledOnce() // the camera's light goes off
  expect(document.querySelector('.camera-live')).toBeNull()
  expect(document.querySelector('.photo-preview')).not.toBeNull()
  expect(document.activeElement.textContent).toBe('Take a photo') // the keyboard is not left nowhere
})

it('closes the laptop camera with its button, with Escape, and when the teacher leaves the page', async () => {
  const { track } = laptopCamera()
  await open({ phone: false })
  await press('Take a photo')
  await press('Close the camera')
  expect(track.stop).toHaveBeenCalledTimes(1)
  expect(document.activeElement.textContent).toBe('Take a photo')
  expect(preparePhoto).not.toHaveBeenCalled()

  await press('Take a photo')
  const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
  await act(async () => document.querySelector('.camera-live button').dispatchEvent(escape))
  expect(track.stop).toHaveBeenCalledTimes(2)

  await press('Take a photo')
  await act(async () => root.unmount())
  expect(track.stop).toHaveBeenCalledTimes(3)
  root = createRoot(document.createElement('div')) // for the tidy-up after each test
})

it.each([
  ['NotAllowedError', 'ಬ್ರೌಸರ್ ಕ್ಯಾಮೆರಾ ಬಳಸಲು ಅನುಮತಿ ನೀಡಲಿಲ್ಲ. ಈ ಪುಟಕ್ಕೆ ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ನೀಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ.'],
  ['NotFoundError', 'ಕ್ಯಾಮೆರಾ ತೆರೆಯಲು ಆಗಲಿಲ್ಲ. ಅದನ್ನು ಬಳಸುತ್ತಿರುವ ಇತರ ಆ್ಯಪ್‌ಗಳನ್ನು ಮುಚ್ಚಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ.'],
])('says what to do when the laptop camera does not open (%s)', async (answer, words) => {
  laptopCamera(answer)
  await open({ phone: false, lang: 'kn' })
  await press('ಫೋಟೋ ತೆಗೆಯಿರಿ')
  expect(document.querySelector('.form-error').textContent).toBe(words)
  expect(document.querySelector('.camera-live')).toBeNull()
  expect(buttons()).toEqual(['ಫೋಟೋ ತೆಗೆಯಿರಿ', 'ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ']) // choosing a photo still works
})

it('on a laptop without a camera has one button', async () => {
  await open({ phone: false })
  expect(buttons()).toEqual(['Choose a photo'])
  expect(document.querySelector('.photo-pick').textContent).toContain('You can also drop a photo here.')
})

it('shows the photo taken, then sends the smaller copy with the question', async () => {
  await open({ phone: true })
  const original = new File([new Uint8Array(8)], 'IMG_0001.jpg', { type: 'image/jpeg' })
  await choose(inputs()[0], original)
  expect(preparePhoto).toHaveBeenCalledWith(original)
  expect(document.querySelector('[role=status]').textContent).toBe(
    'Photo ready to send (300 KB). Check that the whole graph is clear.',
  )
  const preview = document.querySelector('.photo-preview')
  expect([preview.getAttribute('src'), preview.alt]).toEqual(['blob:preview', 'The photo you chose'])

  await act(async () => { await vi.waitFor(() => expect(api.checkCapture).toHaveBeenCalled()) })
  await send()
  expect(api.upload).toHaveBeenCalledWith(small, '', {left:0, top:0, right:100, bottom:100}, false)
  expect(window.location.hash).toBe('#/teacher/abc123')
})

it('takes a photo dropped on the area', async () => {
  await open({ phone: false })
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  drop.dataTransfer = { files: [small] }
  await act(async () => document.querySelector('.photo-pick').dispatchEvent(drop))
  expect(drop.defaultPrevented).toBe(true) // or the browser would open the photo instead
  expect(preparePhoto).toHaveBeenCalledWith(small)
})

it('asks for a photo first, and says when a file is not a photo', async () => {
  await open({ phone: true, lang: 'hi' })
  await send()
  expect(api.upload).not.toHaveBeenCalled()
  expect(document.querySelector('.form-error').textContent).toBe('पहले ग्राफ़ की फ़ोटो चुनें।')

  preparePhoto.mockRejectedValue(new Error('photoUnreadable'))
  await choose(inputs()[1], new File(['x'], 'notes.pdf', { type: 'application/pdf' }))
  expect(document.querySelector('.form-error').textContent).toBe(
    'यह फ़ाइल फ़ोटो के रूप में नहीं खुल सकी। फ़ोटो दोबारा लें, या JPEG या PNG चुनें।',
  )
  expect(document.querySelector('.photo-preview')).toBeNull()
})

const click = (text) =>
  act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent === text).click())

it('removes a wrongly chosen photo before it is uploaded', async () => {
  await open({ phone: false })
  await choose(inputs()[1], small)
  await click('Remove this photo')
  expect(document.querySelector('.photo-preview')).toBeNull()
  expect(document.activeElement.textContent).toBe('Choose a photo')
  await send()
  expect(api.upload).not.toHaveBeenCalled()
})

const graph = (id, title, status) => ({ id, revision: 3, status, table: { title }, created_at: '2026-12-20T10:00:00Z' })
const titles = () => [...document.querySelectorAll('.graph-list a')].map((a) => a.textContent)

it('deletes a graph from the list only after asking, and never a locked one', async () => {
  api.graphs.mockResolvedValue([graph('a', 'Wrong upload', 'NEEDS_REVIEW'), graph('b', 'Bus', 'LOCKED')])
  api.deleteGraph.mockResolvedValue(null)
  await open({ phone: false })
  expect(document.querySelectorAll('.graph-list button')).toHaveLength(1)
  expect(document.querySelector('.graph-list button').getAttribute('aria-label')).toBe('Delete: Wrong upload')

  await click('Delete')
  await click('Keep it')
  expect(api.deleteGraph).not.toHaveBeenCalled()
  expect(document.activeElement.textContent).toBe('Delete')

  await click('Delete')
  await click('Yes, delete it')
  expect(api.deleteGraph).toHaveBeenCalledWith('a', 3)
  expect(titles()).toEqual(['Bus'])
  expect(document.querySelector('.list-status').textContent).toBe('Deleted: Wrong upload')
  expect(document.activeElement.id).toBe('graphs-title')
})

it('keeps a graph that changed, and loads the newest list', async () => {
  api.graphs.mockResolvedValue([graph('a', 'Mine', 'NEEDS_REVIEW')])
  api.deleteGraph.mockRejectedValue(Object.assign(new Error('This graph changed.'), { status: 409 }))
  await open({ phone: false })
  await click('Delete')
  await click('Yes, delete it')
  expect(titles()).toEqual(['Mine'])
  expect(api.graphs).toHaveBeenCalledTimes(2)
  expect(document.querySelector('.graph-list .form-error').textContent).toBe('This graph changed.')
})
