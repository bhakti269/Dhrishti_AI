import { expect, it } from 'vitest'
import { chatAction, command, startsLive } from './commands.js'
import { localSteps, prepareSequence, validateSteps } from './voiceSequence.js'

const plan = text => localSteps(command(text, true))
const state = { lessons: [{id:'one'}, {id:'two'}], graphId:'one', answer:'', inTable:false }

it('builds the ordered request locally, including speed before playback', () => {
  const steps = plan('Hey Drishti, open lesson two, explain the axes, play it slowly and then give me a hint.')
  expect(steps.map(s => s.action)).toEqual(['open lesson', 'describe graph', 'slow speed', 'play', 'hint'])
  expect(prepareSequence(steps, state).lessonId).toBe('two')
  expect(prepareSequence(steps, {...state, answer:'saved draft'}).error).toBe('draftProtected')
  expect(prepareSequence(steps, {...state, inTable:true}).error).toBe('needSound')
})

it.each(['पाठ दो खोलो और फिर सवाल दोहराओ', 'ಪಾಠ ಎರಡು ತೆರೆಯಿರಿ ನಂತರ ಪ್ರಶ್ನೆ ಮತ್ತೆ ಹೇಳಿ'])('handles %s', text => {
  const steps = plan(text)
  expect(steps.map(s => s.action)).toEqual(['open lesson', 'repeat question'])
  expect(steps[0].lesson).toBe(2)
})

it('checks every action before starting', () => {
  expect(prepareSequence(plan('open lesson 99 then play'), state).error).toBe('noLesson')
  expect(validateSteps(plan('open lesson 2 then next lesson'))).toBe(false)
  expect(validateSteps(plan('hint then play'))).toBe(false)
  expect(validateSteps(plan('play and then submit answer'))).toBe(false)
  expect(validateSteps(plan('play then play then play then play then play then play then play'))).toBe(false)
  expect(validateSteps([{action:'play', lesson:0}, {action:'hint', lesson:0, extra:1}])).toBe(false)
  expect(plan('Answer play then give me a hint')).toBeNull()
  expect(plan('No, the other one')).toBeNull()
})

it.each(['open a lesson 2 and then give me a hint', 'open the lesson two and then give me a hint'])('accepts a small extra word: %s', text => {
  const steps = plan(text)
  expect(steps.map(s => s.action)).toEqual(['open lesson', 'hint'])
  expect(steps[0].lesson).toBe(2)
  expect(command('open a lesson 2', true).action).toBe('open lesson 2')
  expect(command('answer open a lesson 2', true).action).toBe('draft')
})

it('knows live chat requests in three languages and leaves questions alone', () => {
  for (const text of ['start live chat', 'start a life chat', 'start live chart', 'start live jet', 'Tati live chat', 'लाइव चैट शुरू करें', 'ಲೈವ್ ಚಾಟ್ ಆರಂಭಿಸಿ']) expect(startsLive(text), text).toBe(true)
  for (const text of ['play the graph', 'start', 'what is a live chat', 'in the live chat', 'no live chat', 'explain the chart']) expect(startsLive(text), text).toBe(false)
  for (const text of ['end live chat', 'India live chart', 'and live chat', 'in the live chat', 'लाइव चैट बंद करें', 'ಲೈವ್ ಚಾಟ್ ನಿಲ್ಲಿಸಿ']) expect(chatAction(text), text).toBe('end')
  for (const text of ['start live chat', 'what is a live chat', 'and when did it stop']) expect(chatAction(text), text).not.toBe('end')
})
