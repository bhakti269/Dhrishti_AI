// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { api } from '../lib/api.js'
vi.mock('../lib/photo.js', async original => ({
  ...(await original()), preparePhoto: async file => ({file, width:800, height:600}),
}))
import TeacherPage from './TeacherPage.jsx'

it('requires a fresh check and confirmation after changing the crop', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:preview' }
    static revokeObjectURL() {}
  })
  vi.spyOn(api, 'health').mockResolvedValue({extractor:'mock'})
  vi.spyOn(api, 'graphs').mockResolvedValue([])
  const check = vi.spyOn(api, 'checkCapture').mockResolvedValue({
    decision:'check', issues:['blur'], width:800, height:600, convergence:0,
  })
  const upload = vi.spyOn(api, 'upload').mockResolvedValue({id:'draft'})
  const container = document.createElement('div')
  const root = createRoot(container)
  const get = selector => container.querySelector(selector)
  try {
    await act(async () => root.render(<TeacherPage lang="en" />))
    const input = get('input[type=file]')
    const file = new File(['photo'], 'photo.jpg')
    Object.defineProperty(input, 'files', {value:[file]})
    await act(async () => input.dispatchEvent(new Event('change', {bubbles:true})))
    const submit = get('button[type=submit]')
    expect(submit.disabled).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(check).toHaveBeenCalledTimes(1)
    expect(submit.disabled).toBe(true)
    await act(async () => get('input[type=checkbox]').click())
    expect(submit.disabled).toBe(false)
    const left = get('input[type=range]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(left, '15')
    await act(async () => left.dispatchEvent(new Event('input',{bubbles:true})))
    expect(submit.disabled).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(get('input[type=checkbox]').checked).toBe(false)
    expect(check.mock.calls[1][1].left).toBe(15)
    expect(upload).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
