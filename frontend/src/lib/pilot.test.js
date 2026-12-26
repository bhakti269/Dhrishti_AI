import { describe, expect, it } from 'vitest'
import { EventLog, describeEvent, finalAnswer, formatSeconds, learnerCodeProblem } from './pilot.js'
import { describeTable } from './words.js'
import { GRAPHS } from '../data/graphs.js'

describe('learner codes', () => {
  it('accepts codes with a number and refuses names', () => {
    expect(learnerCodeProblem('L3')).toBe(null)
    expect(learnerCodeProblem(' Learner 3 ')).toBe(null)
    expect(learnerCodeProblem('Ravi')).toBe('noNumber')
    expect(learnerCodeProblem('')).toBe('empty')
    expect(learnerCodeProblem('L3;')).toBe('chars')
    expect(learnerCodeProblem('L'.repeat(20) + '3')).toBe('chars')
  })
})

describe('final answer', () => {
  const turns = [
    { role: 'student', text: 'first try' },
    { role: 'tutor', text: 'a hint' },
    { role: 'student', text: 'stopped from 4 to 7' },
    { role: 'tutor', text: 'Correct' },
  ]
  it('prefers the answer box, else the last answer sent', () => {
    expect(finalAnswer('  typed now ', turns)).toBe('typed now')
    expect(finalAnswer('', turns)).toBe('stopped from 4 to 7')
    expect(finalAnswer(' ', [])).toBe('')
    // a direct question to the assistant is not an answer
    const asked = [...turns, { role: 'student', text: 'How do I play it?', question: true }]
    expect(finalAnswer('', asked)).toBe('stopped from 4 to 7')
  })
})

describe('event log', () => {
  it('times events from the start and sends them in batches of 200', async () => {
    let clock = 1000
    const sent = []
    const log = new EventLog(async (events) => sent.push(events), () => clock)
    clock = 1250
    log.add('play')
    clock = 2000
    log.add('step', 3)
    for (let i = 0; i < 250; i += 1) log.add('step', i)
    await log.flush()
    expect(sent[0][0]).toEqual({ t: 250, kind: 'play', detail: '' })
    expect(sent[0][1]).toEqual({ t: 1000, kind: 'step', detail: '3' })
    expect(sent.map((b) => b.length)).toEqual([200, 52])
  })

  it('keeps events that failed to send, and sends them next time', async () => {
    let fail = true
    const sent = []
    const log = new EventLog(async (events) => {
      if (fail) throw new Error('offline')
      sent.push(...events)
    }, () => 0)
    log.add('play')
    await expect(log.flush()).rejects.toThrow('offline')
    fail = false
    log.add('pause')
    await log.flush()
    expect(sent.map((e) => e.kind)).toEqual(['play', 'pause'])
  })

  it('cuts long details to 40 characters', () => {
    const log = new EventLog(async () => {}, () => 0)
    log.add('lang', 'x'.repeat(100))
    expect(log.pending[0].detail).toHaveLength(40)
  })
})

describe('results text', () => {
  it('formats times', () => {
    expect(formatSeconds(null)).toBe('—')
    expect(formatSeconds(42.4)).toBe('42 s')
    expect(formatSeconds(83.4)).toBe('1 min 23 s')
  })

  it('describes logged events for the teacher', () => {
    expect(describeEvent({ kind: 'step', detail: '2' })).toBe('Step to reading 3')
    expect(describeEvent({ kind: 'speed', detail: 'slow' })).toBe('Speed: slow')
    const tutor = JSON.stringify({ verdict: 'not_yet', level: 2, source: 'x', reply: 'What does the pitch mean?' })
    expect(describeEvent({ kind: 'tutor', detail: tutor })).toBe('Assistant (hints used 2, tutor: not yet): What does the pitch mean?')
    const grounded = JSON.stringify({ verdict: 'not_yet', level: 2, reply: 'Check the axis.', misconception: 'pitch_is_speed' })
    expect(describeEvent({ kind: 'tutor', detail: grounded })).toContain('Hint focus: pitch versus speed')
    expect(describeEvent({ kind: 'tutor', detail: grounded }, 'hi')).toContain('सुर और गति')
    expect(describeEvent({ kind: 'tutor', detail: grounded }, 'kn')).toContain('ಸ್ವರ ಮತ್ತು ವೇಗ')
    expect(describeEvent({ kind: 'tutor', detail: 'broken' })).toBe('Assistant reply')
  })
})

describe('table mode', () => {
  it('reads every reading in order', () => {
    const text = describeTable(GRAPHS[0], 'en')
    expect(text.startsWith('Time and distance: 0 minutes, 0 kilometres. 2 minutes, 1 kilometre.')).toBe(true)
    expect(text.endsWith('9 minutes, 3 kilometres.')).toBe(true)
    expect(describeTable(GRAPHS[0], 'hi')).toContain('समय और दूरी:')
  })
})

describe('evidence retry safety', () => {
  it('retries the same batch id even after new controls arrive', async () => {
    let fail = true
    const ids = []
    const log = new EventLog(async (_, id) => {
      ids.push(id)
      if (fail) throw new Error('response lost')
    })
    log.add('play')
    await expect(log.flush()).rejects.toThrow('response lost')
    log.add('pause')
    fail = false
    await Promise.all([log.flush(), log.flush()])
    expect(ids[0]).toBe(ids[1])
    expect(ids[2]).not.toBe(ids[0])
    expect(ids).toHaveLength(3)
  })
})
