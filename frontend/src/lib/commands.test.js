import { expect, it, vi, afterEach } from 'vitest'
import { command } from './commands.js'
import { listen } from './listen.js'
import { api } from './api.js'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('requires a wake phrase and separates draft text from actions', () => {
  expect(command('submit answer', false)).toBeNull()
  expect(command('Hey Drishti, play graph.', false).action).toBe('play graph')
  expect(command('Hi Dristi', false).action).toBe('wake')
  expect(command('Answer Submit answer', true)).toEqual({ action: 'draft', wake: false, value: 'Submit answer' })
})
it('ends once on browser speech failure', async () => {
  vi.stubGlobal('window', { SpeechRecognition: class {
    start() { this.onerror({error:'network'}); this.onend() }
  } })
  const end = vi.fn()
  const stop = listen('en', {onEnd:end})
  await vi.waitFor(() => expect(end).toHaveBeenCalledWith('listenNetwork'))
  stop.cancel()
  expect(end).toHaveBeenCalledTimes(1)
})
it('uses the local recorder without browser speech and releases the microphone', async () => {
  const track = {stop:vi.fn()}
  vi.stubGlobal('navigator', {mediaDevices:{getUserMedia:async () => ({getTracks:()=>[track]})}})
  vi.stubGlobal('MediaRecorder', class {
    mimeType = 'audio/webm'
    start() { this.state='recording' }
    stop() { this.ondataavailable({data:new Blob(['sample'])}); this.onstop() }
  })
  vi.spyOn(api,'transcribe').mockResolvedValue({text:'four'})
  const onText = vi.fn()
  const stop = listen('en', {mode:'local', onText, onEnd:vi.fn()})
  await new Promise(resolve => setTimeout(resolve, 0))
  stop()
  await vi.waitFor(() => expect(onText).toHaveBeenCalledWith('four'))
  expect(track.stop).toHaveBeenCalled()
})
