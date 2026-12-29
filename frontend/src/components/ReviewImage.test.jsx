// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { api } from '../lib/api.js'
import ReviewScreen from './ReviewScreen.jsx'

it('shows the suspect row and requires a manual save before confirmation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const record = {
    id: 'sample', status: 'REVIEW_REQUIRED', revision: 1, extractor: 'fixture',
    created_at: '2026-12-26T14:00:00Z', question: 'When did the bus stop?', warnings: [], problems: [],
    table: {
      title: 'Bus', confidence_notes: '',
      x_axis: { label: 'Time', unit: 'minutes', min: 0, max: 10, tick_step: 1 },
      y_axis: { label: 'Distance', unit: 'km', min: 0, max: 4, tick_step: 1 },
      points: [{ x: 0, y: 0 }, { x: 4, y: 2 }, { x: 7, y: 2 }],
    },
    image_check: { state: 'suspicious', reason: 'markers', unmatched_rows: [2], extra_markers: 1 },
  }
  vi.spyOn(api, 'graph').mockResolvedValue(record)
  const save = vi.spyOn(api, 'save').mockResolvedValue({ ...record, revision: 2, status: 'NEEDS_REVIEW' })
  const container = document.createElement('div')
  const root = createRoot(container)
  const button = text => [...container.querySelectorAll('button')].find(b => b.textContent === text)
  try {
    await act(async () => root.render(<ReviewScreen id="sample" lang="en" />))
    expect(container.textContent).toContain('2 of 3 readings matched')
    const row = container.querySelector('tr.flagged')
    expect(row.textContent).toContain('No unique marker')
    expect(row.querySelector('input').value).toBe('4')
    expect(button('Lock for students').disabled).toBe(true)
    await act(async () => button('Save changes').click())
    expect(save).toHaveBeenCalledOnce()
    expect(container.querySelector('.confirm input').checked).toBe(false)
    expect(button('Save changes').disabled).toBe(true)
    const input = row.querySelector('input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '5')
    await act(async () => input.dispatchEvent(new Event('input', { bubbles: true })))
    expect(container.querySelector('tr.flagged')).toBeNull()
    expect(button('Lock for students').disabled).toBe(true)
  } finally {
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('falls back to side-by-side review, calibrates manually and updates only the preview while editing', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(api, 'graph').mockResolvedValue({
    id: 'oblique', status: 'REVIEW_REQUIRED', revision: 1, extractor: 'fixture',
    created_at: '2026-12-26T14:00:00Z', question: 'When did the bus stop?', warnings: [], problems: [],
    table: {
      title: 'Bus', confidence_notes: '',
      x_axis: { label: 'Time', unit: 'minutes', min: 0, max: 10, tick_step: 1 },
      y_axis: { label: 'Distance', unit: 'km', min: 0, max: 4, tick_step: 1 },
      points: [{ x: 0, y: 0 }, { x: 4, y: 2 }, { x: 7, y: 2 }],
    },
    image_check: { state: 'unverified', reason: 'grid', unmatched_rows: [], markers: [] },
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const get = selector => container.querySelector(selector)
  const click = async text => act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === text).click())
  try {
    await act(async () => root.render(<ReviewScreen id="oblique" lang="en" />))
    const photo = get('.photo img')
    Object.defineProperties(photo, { naturalWidth: {value: 1000}, naturalHeight: {value: 500} })
    await act(async () => photo.dispatchEvent(new Event('load')))
    expect(get('.table-dot')).toBeNull()
    await click('Set plot corners')
    const picker = get('.corner-picker')
    expect(document.activeElement).toBe(picker)
    picker.getBoundingClientRect = () => ({left: 0, top: 0, width: 500, height: 250})
    const place = (clientX, clientY) => act(async () => picker.dispatchEvent(
      new MouseEvent('click', {bubbles:true, detail:1, clientX, clientY})))
    await place(50,225)
    await place(450,225)
    await place(450,25)
    await place(450,25)
    expect(get('.photo [role=alert]')).toBeTruthy()
    await place(50,25)
    expect(get('#projection-1').style.left).toBe('42%')
    await act(async () => get('#projection-1').click())
    const input = get('tr[aria-current] input')
    expect(document.activeElement).toBe(input)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '5')
    await act(async () => input.dispatchEvent(new Event('input', {bubbles:true})))
    expect(get('#projection-1').style.left).toBe('50%')
    await click('Hide markers')
    expect(get('.table-dot')).toBeNull()
    await click('Show markers')
    await act(async () => get('tr .locate-reading').click())
    expect(document.activeElement).toBe(get('#projection-0'))
    await click('Reset corners')
    expect(get('.table-dot')).toBeNull()
    expect(input.value).toBe('5')
    expect(get('.confirm input').checked).toBe(false)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('compares both cropped photos without projecting corrected coordinates on the original view', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const record = {
    id: 'corrected', revision: 1, status: 'NEEDS_REVIEW', extractor: 'fixture',
    perspective_corrected: true, created_at: '2026-12-26T14:00:00Z',
    question: 'What happened?', warnings: [], problems: [],
    table: {
      title: 'Bus', confidence_notes: '',
      x_axis: {label:'Time', unit:'minutes', min:0, max:10, tick_step:1},
      y_axis: {label:'Distance', unit:'km', min:0, max:4, tick_step:1},
      points: [{x:0,y:0}, {x:4,y:2}],
    },
    image_check: {state:'aligned', reason:'markers', bounds:[50,50,550,450],
      markers:[[50,450],[250,250]], unmatched_rows:[], extra_markers:0},
  }
  vi.spyOn(api, 'graph').mockResolvedValue(record)
  const save = vi.spyOn(api, 'save').mockResolvedValue({...record,revision:2})
  const container = document.createElement('div')
  const root = createRoot(container)
  const get = selector => container.querySelector(selector)
  const load = () => act(async () => {
    const img = get('.photo img')
    Object.defineProperties(img, {naturalWidth:{value:600}, naturalHeight:{value:500}})
    img.dispatchEvent(new Event('load'))
  })
  try {
    await act(async () => root.render(<ReviewScreen id="corrected" lang="en" />))
    await load()
    const input = get('tbody tr:nth-child(2) td:nth-child(3) input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'3')
    await act(async () => input.dispatchEvent(new Event('input', {bubbles:true})))
    expect(get('#projection-1').style.top).toBe('30%')
    await act(async () => get('.correction button').click())
    await load()
    expect(get('.photo img').src).toContain('/image?before=true')
    expect(get('.table-dot')).toBeNull()
    expect(get('.photo-dot')).toBeNull()
    await act(async () => get('.correction button').click())
    await load()
    expect(get('#projection-1').style.top).toBe('30%')
    expect(get('.confirm input').checked).toBe(false)
    await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Save changes').click())
    expect(save.mock.calls[0][1].table.points[1].y).toBe(3)
  } finally {
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
