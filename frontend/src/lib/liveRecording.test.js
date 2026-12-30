import { afterEach, expect, it, vi } from 'vitest'
import { api } from './api.js'
import { listen } from './listen.js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('previews local audio and waits for the worker before sending the complete clip after silence', async () => {
  vi.useFakeTimers()
  let volume = 0.2, recorder, finishPreview
  const stop = vi.fn()
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) } })
  vi.stubGlobal('window', { AudioContext: class {
    state = 'running'
    createAnalyser() { return { fftSize:32, getFloatTimeDomainData: data => data.fill(volume) } }
    createMediaStreamSource() { return { connect() {} } }
    async close() {}
  } })
  vi.stubGlobal('MediaRecorder', class {
    mimeType = 'audio/webm'
    start() { recorder = this; this.state = 'recording' }
    chunk(data) { this.ondataavailable({ data: new Blob([data]) }) }
    stop() { this.state = 'inactive'; this.chunk('end'); this.onstop() }
  })
  const stt = vi.spyOn(api, 'transcribe')
    .mockReturnValueOnce(new Promise(resolve => { finishPreview = resolve }))
    .mockResolvedValueOnce({ text: 'What about four?' })
  const onEnd = vi.fn(), onText = vi.fn()
  listen('en', { mode:'local', live:true, onText, onEnd })
  await vi.advanceTimersByTimeAsync(1400)
  recorder.chunk('begin')
  expect(stt).toHaveBeenCalledOnce()
  volume = 0
  await vi.advanceTimersByTimeAsync(800)
  expect(stop).toHaveBeenCalledOnce()
  expect(stt).toHaveBeenCalledOnce()
  finishPreview({ text: 'What about' })
  await vi.advanceTimersByTimeAsync(1)
  expect(await stt.mock.calls[1][0].text()).toBe('beginend')
  expect(onText).toHaveBeenCalledOnce()
  expect(onText).toHaveBeenCalledWith('What about four?')
  expect(onEnd).toHaveBeenCalledWith(null)
})
