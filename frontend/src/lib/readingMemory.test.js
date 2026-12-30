import { expect, it } from 'vitest'
import { GRAPHS } from '../data/graphs.js'
import { comparisonReply, rememberRow, recentRows } from './readingMemory.js'
import { routeConversation } from './conversation.js'

const graph = GRAPHS[0]
it('stores only distinct verified row references scoped to a revision and expires each independently', () => {
  let memory = rememberRow(null, graph, 0, 0)
  memory = rememberRow(memory, graph, 2, 1000)
  memory = rememberRow(memory, graph, 3, 2000)
  memory = rememberRow(memory, graph, 3, 3000)
  expect(recentRows(memory, graph, 4000).map(r => r.index)).toEqual([2,3])
  expect(recentRows(memory, graph, 121000).map(r => r.index)).toEqual([3])
  expect(recentRows(memory, graph, 123000)).toEqual([])
  expect(recentRows(memory, GRAPHS[1], 4000)).toEqual([])
  expect(recentRows(memory, {...graph, revision:2}, 4000)).toEqual([])
})

it('checks interior rows before calling an interval flat, including reversed requests', () => {
  const dip = {...graph, points:[{x:0,y:2},{x:1,y:1},{x:2,y:2}]}
  const reply = comparisonReply(dip, [{index:2},{index:0}], 'en')
  expect(reply).toContain('1 minute, 1 kilometre')
  expect(reply).toContain('not flat')
})

it.each([['Why are both the same?', 'en'], ['दोनों समान क्यों हैं?', 'hi'], ['ಎರಡೂ ಏಕೆ ಒಂದೇ?', 'kn']])('handles %s locally', (text, lang) => {
  expect(routeConversation(text)).toEqual({action:'compare readings'})
  const reply = comparisonReply(graph, [{index:2},{index:3}], lang)
  expect(reply).toContain('4')
  expect(reply).toContain('7')
})
