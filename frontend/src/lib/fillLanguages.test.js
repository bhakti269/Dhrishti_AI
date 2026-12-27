import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { recordToForm } from './review.js'

let applyFills, fillJobs, hasAuto, runJobs, textOf, translate
const EMPTY = recordToForm({ table: null })

// A stand-in for Chrome's translator: "[hi] text"
function fakeTranslator(options = {}) {
  const create = vi.fn(async ({ targetLanguage, monitor }) => {
    monitor({ addEventListener: (_, tell) => options.download && tell({ loaded: 0.2 }) })
    if (options.refuse) throw new Error('NotAllowedError')
    return { translate: async (text) => `[${targetLanguage}] ${text}` }
  })
  vi.stubGlobal('Translator', { create })
  return create
}

async function fillAll(form, auto = {}, prefer = 'en') {
  const { done } = await runJobs(fillJobs(form, auto, prefer))
  return applyFills(form, auto, done)
}

// The file remembers finished translations, so each test gets a fresh copy
beforeEach(async () => {
  vi.resetModules()
  ;({ applyFills, fillJobs, hasAuto, runJobs, textOf, translate } = await import('./fillLanguages.js'))
})
afterEach(() => vi.unstubAllGlobals())

describe('filling the other languages', () => {
  it.each([
    ['en', 'question', ['hi', 'kn']],
    ['hi', 'question_hi', ['en', 'kn']],
    ['kn', 'question_kn', ['en', 'hi']],
  ])('fills the other two when only %s is typed', async (from, field, others) => {
    fakeTranslator()
    const { form } = await fillAll({ ...EMPTY, [field]: `Typed in ${from}` }, {}, from)
    for (const code of others) expect(textOf(form, 'question', code)).toBe(`[${code}] Typed in ${from}`)
    expect(form[field]).toBe(`Typed in ${from}`)
  })

  it('knows the lesson texts and the sample graph without a translator', async () => {
    vi.stubGlobal('Translator', undefined)
    expect(await translate('time', 'en', 'kn')).toBe('ಸಮಯ')
    expect(await translate('दूरी', 'hi', 'en')).toBe('Distance')
    expect(await translate('When did the bus stop, and how do you know?', 'en', 'hi')).toBe('बस कब रुकी, और आपको कैसे पता चला?')
  })

  it('never replaces what the teacher typed', async () => {
    fakeTranslator()
    const typed = { ...EMPTY, title: 'My cyclist', title_hi: 'मेरा शीर्षक' }
    const first = await fillAll(typed)
    expect(first.form.title_hi).toBe('मेरा शीर्षक')
    const corrected = { ...first.form, title: 'My runner', title_kn: 'ನನ್ನ ಶೀರ್ಷಿಕೆ' }
    expect((await fillAll(corrected, first.auto)).form.title_kn).toBe('ನನ್ನ ಶೀರ್ಷಿಕೆ')
  })

  it('updates its own text when the teacher changes the one it came from', async () => {
    fakeTranslator()
    const first = await fillAll({ ...EMPTY, title: 'Old' })
    expect(hasAuto(first.form, first.auto, 'hi')).toBe(true)
    expect(fillJobs(first.form, first.auto, 'hi')).toEqual([])
    const second = await fillAll({ ...first.form, title: 'New' }, first.auto)
    expect(second.form.title_hi).toBe('[hi] New')
  })

  it('does not bring back a text the teacher has just cleared', async () => {
    fakeTranslator()
    const { form, auto } = await fillAll({ ...EMPTY, title: 'Old title' })
    expect(fillJobs({ ...form, title: '' }, auto, 'en')).toEqual([])
  })

  it('drops a translation that arrives after the teacher typed there', async () => {
    fakeTranslator()
    const form = { ...EMPTY, title: 'Late' }
    const { done } = await runJobs(fillJobs(form, {}, 'en'))
    expect(applyFills({ ...form, title_hi: 'मेरा' }, {}, done).form.title_hi).toBe('मेरा')
    expect(applyFills({ ...form, title: 'Changed' }, {}, done).form.title_hi).toBe('')
  })

  it('reports a failure, leaves the text empty and can try again', async () => {
    fakeTranslator({ refuse: true })
    const form = { ...EMPTY, title: 'Needs a click first' }
    const { done, failed } = await runJobs(fillJobs(form, {}, 'en'))
    expect([done, failed]).toEqual([[], 2])
    fakeTranslator()
    expect((await fillAll(form)).form.title_hi).toBe('[hi] Needs a click first')
  })

  it('leaves out a translation too long to be saved', async () => {
    vi.stubGlobal('Translator', { create: async () => ({ translate: async () => 'x'.repeat(101) }) })
    const form = { ...EMPTY, x: { ...EMPTY.x, label: 'Long name' } }
    expect((await runJobs(fillJobs(form, {}, 'en'))).failed).toBe(2)
  })

  it('opens a new translator when the open one has stopped working', async () => {
    let opened = 0
    vi.stubGlobal('Translator', {
      create: async () => {
        opened += 1
        const mine = opened
        let used = 0
        return {
          translate: async (text) => {
            used += 1
            if (mine === 1 && used > 1) throw new Error('UnknownError')
            return `${mine}: ${text}`
          },
        }
      },
    })
    expect(await translate('One', 'en', 'hi')).toBe('1: One')
    expect(await translate('Two', 'en', 'hi')).toBe('2: Two')
    expect(await translate('Three', 'en', 'hi')).toBe('2: Three')
    expect(opened).toBe(2)
  })

  it('empties its old translation when the changed text cannot be translated', async () => {
    fakeTranslator()
    const first = await fillAll({ ...EMPTY, title: 'Old', title_kn: 'ನನ್ನ' })
    vi.resetModules()
    const fresh = await import('./fillLanguages.js')
    vi.stubGlobal('Translator', undefined)
    const changed = { ...first.form, title: 'New' }
    const { done, failed } = await fresh.runJobs(fresh.fillJobs(changed, first.auto, 'en'))
    const { form } = fresh.applyFills(changed, first.auto, done)
    expect([failed, form.title_hi, form.title_kn]).toEqual([1, '', 'ನನ್ನ'])
  })

  it('says when the language pack is being downloaded, and gets it once', async () => {
    const create = fakeTranslator({ download: true })
    const onDownload = vi.fn()
    await runJobs(fillJobs({ ...EMPTY, title: 'One', question: 'Two' }, {}, 'en'), onDownload)
    expect(onDownload).toHaveBeenCalledTimes(2)
    expect(create).toHaveBeenCalledTimes(2) // Hindi and Kannada, not once per text
  })
})
