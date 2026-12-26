import { describe, expect, it } from 'vitest'
import { applySuggestion, formToEdit, previewGraph, recordToForm, sameForm } from './review.js'

const RECORD = {
  question: 'When did the bus stop?',
  hindi: { title: 'बस का ग्राफ़', question: '', x_label: 'समय', y_label: '' },
  kannada: { title: '', question: 'ಬಸ್ ಯಾವಾಗ ನಿಂತಿತು?', x_label: '', y_label: 'ದೂರ' },
  table: {
    title: 'Distance-time graph of a bus',
    x_axis: { label: 'Time', unit: 'minutes', min: 0, max: 10, tick_step: 1 },
    y_axis: { label: 'Distance', unit: 'km', min: 0, max: 4, tick_step: 1 },
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 2 },
      { x: 7, y: 2.4 },
    ],
    confidence_notes: '',
  },
}

describe('review form', () => {
  it('round-trips a record without changing it', () => {
    const { edit, errors } = formToEdit(recordToForm(RECORD))
    expect(errors).toEqual([])
    expect(edit.table).toEqual(RECORD.table)
    expect(edit.question).toBe(RECORD.question)
    expect(edit.hindi).toEqual(RECORD.hindi)
    expect(edit.kannada).toEqual(RECORD.kannada)
  })

  it('previews each language, and uses English where nothing was typed', () => {
    const preview = previewGraph(recordToForm(RECORD))
    expect(preview.y_axis.label).toEqual({ en: 'Distance', hi: 'Distance', kn: 'ದೂರ' })
    expect(preview.title.kn).toBe('Distance-time graph of a bus')
  })

  it('starts empty when the AI could not read the photo, so nothing made up can be saved', () => {
    const form = recordToForm({ question: 'Q', table: null, error: 'busy' })
    expect(form.points).toEqual([
      { x: '', y: '' },
      { x: '', y: '' },
    ])
    const { errors } = formToEdit(form)
    expect(errors).toContain('The x axis maximum is not a number.')
    expect(errors).toContain('Reading 1: y is not a number.')
  })

  it('refuses half-typed numbers instead of sending them', () => {
    const form = recordToForm(RECORD)
    form.points[1].y = ''
    form.x.tick_step = 'abc'
    const { errors } = formToEdit(form)
    expect(errors).toEqual(['The x axis step is not a number.', 'Reading 2: y is not a number.'])
  })

  it('accepts a decimal comma', () => {
    const form = recordToForm(RECORD)
    form.points[2].y = '2,5'
    expect(formToEdit(form).edit.table.points[2].y).toBe(2.5)
  })

  it('applies a suggestion only to the chosen value', () => {
    const form = applySuggestion(recordToForm(RECORD), { point: 3, axis: 'y', suggestion: 2 })
    expect(form.points[2]).toEqual({ x: '7', y: '2' })
    expect(form.points[1]).toEqual({ x: '4', y: '2' })
  })

  it('notices unsaved changes', () => {
    const a = recordToForm(RECORD)
    expect(sameForm(a, recordToForm(RECORD))).toBe(true)
    expect(sameForm(a, { ...a, title: 'x' })).toBe(false)
  })

  it('a failed extraction starts with an empty table to type in', () => {
    const form = recordToForm({ question: '', table: null })
    expect(form.points).toHaveLength(2)
    expect(form.x.unit).toBe('')
  })
})

describe('preview', () => {
  it('uses Hindi where given and English otherwise', () => {
    const g = previewGraph(recordToForm(RECORD))
    expect(g.title).toEqual({ en: 'Distance-time graph of a bus', hi: 'बस का ग्राफ़', kn: 'Distance-time graph of a bus' })
    expect(g.y_axis.label).toEqual({ en: 'Distance', hi: 'Distance', kn: 'ದೂರ' })
    expect(g.points).toHaveLength(3)
  })

  it('is not drawn while the table cannot be drawn', () => {
    const backwards = recordToForm(RECORD)
    backwards.points[2].x = '1'
    expect(previewGraph(backwards)).toBeNull()
    const noStep = recordToForm(RECORD)
    noStep.y.tick_step = '0'
    expect(previewGraph(noStep)).toBeNull()
    const tinyStep = recordToForm(RECORD)
    tinyStep.x.tick_step = '0.001'
    expect(previewGraph(tinyStep)).toBeNull()
    const outOfRange = recordToForm(RECORD)
    outOfRange.points[0].y = '1000'
    expect(previewGraph(outOfRange)).toBeNull()
    const tooMany = recordToForm(RECORD)
    tooMany.points = Array.from({ length: 101 }, (_, i) => ({ x: String(i), y: '0' }))
    expect(previewGraph(tooMany)).toBeNull()
  })
})
