// @vitest-environment jsdom
import { mayContinue } from '../lib/conversation.js'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import App from '../App.jsx'
import { AudioEngine } from '../lib/audioEngine.js'
import { api } from '../lib/api.js'

let current, speech, host, root, audio, tutor
const find = selector => host.querySelector(selector)
const say = async transcript => {
  await act(async () => {
    current.onresult({ results: [Object.assign([{ transcript }], { isFinal:true })] })
    current.onend()
    await vi.advanceTimersByTimeAsync(mayContinue(transcript) ? 1900 : 400)
  })
}
beforeEach(async () => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('SpeechRecognition', class {
    start() { current = this }
    stop() {}
    abort() { current = null }
  })
  speech = []
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text } })
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{lang:'en-IN',localService:true}],
    cancel: vi.fn(), speak: utterance => speech.push(utterance),
  })
  vi.spyOn(api, 'lessons').mockResolvedValue([])
  tutor = vi.spyOn(api, 'tutorTurn').mockResolvedValue({reply:'First clue', level:1})
  audio = vi.spyOn(AudioEngine.prototype, 'play').mockImplementation(() => {})
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<App lang="en" studentChange={{current:null}} health={{tutor:'gemini'}} />))
  await act(async () => find('.launcher').click())
  await act(async () => find('.live-toggle').click())
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('shows interim words, sends once, speaks the visible reply and waits for silence to listen again', async () => {
  const first = current
  await act(async () => first.onresult({ results: [Object.assign([{ transcript:'What about' }], {isFinal:false})] }))
  expect(find('.live-partial').textContent).toContain('What about')
  expect(tutor).not.toHaveBeenCalled()
  const result = 'At 4 minutes the distance is 2 kilometres.'
  tutor.mockImplementationOnce(async () => {
    speechSynthesis.speaking = true
    return { kind:'reading', reply:result, level:0 }
  })
  await say('What about four?')
  expect(tutor).toHaveBeenCalledTimes(1)
  expect(tutor.mock.calls[0][0].answer).toBe('What about four?')
  expect(find('.live-partial')).toBeNull()
  expect(find('.turns').textContent).toContain(result)
  expect(speech.at(-1).text).toBe(result)
  await act(async () => vi.advanceTimersByTimeAsync(800))
  expect(current).not.toBe(first)
  await say(result)
  expect(tutor).toHaveBeenCalledOnce()
  expect(find('.live-partial')).toBeNull()
  speechSynthesis.speaking = false
  await act(async () => vi.advanceTimersByTimeAsync(600))
  expect(current).not.toBe(first)
  await say('Give me a random reading')
  expect(tutor).toHaveBeenCalledTimes(2)
})

it('pauses and resumes from the saved position without needing a wake word or backend', async () => {
  const stop = vi.spyOn(AudioEngine.prototype, 'stop').mockReturnValue(2)
  await say('Play the graph')
  expect(audio).toHaveBeenCalledOnce()
  await say('Could you pause the graph please?')
  expect(stop).toHaveBeenCalled()
  expect(find('.turns').textContent).toContain('Paused')
  await say('Resume')
  expect(audio.mock.calls.at(-1)[0].fromX).toBe(2)
  expect(tutor).not.toHaveBeenCalled()
  await say('When did the bus stop?')
  expect(tutor.mock.calls[0][0].answer).toBe('When did the bus stop?')
})

it('does not send unfinished speech or play a stale answer after closing', async () => {
  await act(async () => {
    current.onresult({ results: [Object.assign([{ transcript:'unfinished' }], {isFinal:false})] })
    current.onend()
    await vi.advanceTimersByTimeAsync(400)
  })
  expect(tutor).not.toHaveBeenCalled()
  let finish
  tutor.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await say('Tell me a reading')
  await act(async () => find('.dismiss').click())
  expect(tutor.mock.calls[0][0].signal.aborted).toBe(true)
  await act(async () => finish({reply:'late answer',level:1}))
  expect(find('.turns').textContent).not.toContain('late answer')
  expect(speech.at(-1).text).not.toBe('late answer')
})

it('ends by voice and can start again from hands-free without a competing microphone', async () => {
  await say('Stop listening')
  expect(find('.live-toggle').textContent).toContain('Start live chat')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti, start live chat')
  expect(find('.live-toggle').textContent).toContain('End live chat')
  expect(find('.hands')).toBeNull()
  await say('Explain the axes')
  expect(find('.turns').textContent).toContain('minutes')
  expect(tutor).not.toHaveBeenCalled()
})

it('stops on permission failure without repeatedly asking or sending a partial question', async () => {
  await act(async () => {
    current.onerror({ error:'not-allowed' })
    await vi.advanceTimersByTimeAsync(5000)
  })
  expect(find('.live-toggle').textContent).toContain('Start live chat')
  expect(find('.voice-note').textContent).toMatch(/microphone/i)
  expect(tutor).not.toHaveBeenCalled()
})

it('allows an emergency pause after the hands-free wake window has expired', async () => {
  await say('Stop listening')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti, play the graph')
  expect(audio).toHaveBeenCalledOnce()
  const stop = vi.spyOn(AudioEngine.prototype, 'stop').mockReturnValue(2)
  await act(async () => vi.advanceTimersByTimeAsync(32000))
  await say('Please pause the graph')
  expect(stop).toHaveBeenCalledOnce()
})

it('teaches from the beginning, navigates readings and answers a question in one session', async () => {
  await say("I don't understand this graph at all. Can you teach me from the beginning?")
  expect(speech.at(-1).text).toContain('First comes')
  await say('Next reading')
  expect(speech.at(-1).text).toContain('2 minutes')
  await say('What does that mean?')
  expect(speech.at(-1).text).toContain('larger than')
  expect(tutor).not.toHaveBeenCalled()
  await say('Hey Drishti, give me a random reading')
  expect(tutor.mock.lastCall[0].answer).toBe('give me a random reading')
  await say('Repeat that')
  expect(speech.at(-1).text).toBe('First clue')
  expect(tutor).toHaveBeenCalledOnce()
})

it('reads the last verified row under the moving cursor and resumes from a rewound reading', async () => {
  vi.spyOn(AudioEngine.prototype, 'currentX').mockReturnValue(7.6)
  vi.spyOn(AudioEngine.prototype, 'stop').mockReturnValue(7.6)
  await say('Play it slowly then give me a hint')
  const stale = audio.mock.lastCall[0].onEnd
  await say("What's the reading here?")
  expect(speech.at(-1).text).toContain('7 minutes')
  await act(async () => stale())
  await say('Wait, go back a little')
  expect(speech.at(-1).text).toContain('4 minutes')
  await say('Resume')
  expect(audio.mock.lastCall[0].fromX).toBe(4)
  expect(tutor).not.toHaveBeenCalled()
})

it('runs an ordered plan and stays live on the newly selected lesson', async () => {
  const first = find('.start select').value
  await say('Open lesson two, explain the axes, play it slowly and then give me a hint.')
  const lesson = find('.start select').value
  expect(lesson).not.toBe(first)
  expect(find('.live-toggle').textContent).toContain('End live chat')
  await act(async () => speech.at(-1).onend())
  expect(find('.turns').textContent).toContain('Across')
  await act(async () => speech.at(-1).onend())
  expect(tutor).not.toHaveBeenCalled()
  await act(async () => audio.mock.lastCall[0].onEnd())
  expect(tutor.mock.lastCall[0]).toMatchObject({lessonId:lesson,answer:''})
  await say('What about four minutes?')
  expect(tutor.mock.lastCall[0]).toMatchObject({lessonId:lesson,answer:'What about four minutes?'})
})

it('uses opt-in intent routing, ignores late suggestions, and falls back to grounded tutoring', async () => {
  const intent = vi.spyOn(api,'voiceIntent')
  await say('Show me numbers instead')
  expect(intent).not.toHaveBeenCalled()
  await act(async () => find('.live-chat input').click())
  intent.mockResolvedValueOnce({action:'table mode',lesson:0})
  await say('Show me numbers instead')
  expect(find('.readings')).toBeTruthy()
  let finish
  intent.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await say('Could we go back to sounds')
  await say('Explain the axes')
  expect(intent.mock.lastCall[2].aborted).toBe(true)
  await act(async () => finish({action:'sound mode',lesson:0}))
  expect(find('.readings')).toBeTruthy()
  intent.mockRejectedValueOnce(new Error('offline'))
  await say('I am confused by the slope')
  expect(tutor.mock.lastCall[0].answer).toBe('I am confused by the slope')
  await say('When did the bus stop?')
  expect(intent).toHaveBeenCalledTimes(3)
})

it('answers an addressed hands-free question without treating background words as a submission', async () => {
  await say('Stop listening')
  await act(async () => find('.hands .primary').click())
  tutor.mockResolvedValueOnce({kind:'reading',reading_x:4,reply:'At 4 minutes the distance is 2 kilometres.',level:0})
  await say('Hey Drishti, what about four minutes?')
  expect(tutor.mock.lastCall[0].answer).toBe('what about four minutes?')
  // Still in conversation: a follow-up question needs no name, other talk is ignored.
  await say('And at 7 minutes?')
  expect(tutor).toHaveBeenCalledTimes(2)
  await say('What is the distance at 2 minutes?')
  expect(tutor).toHaveBeenCalledTimes(3)
  await say('The bus stopped at seven')
  await say('Can you get me a coffee')
  expect(tutor).toHaveBeenCalledTimes(3)
  // After a quiet minute it says once that it is resting, and needs its name again.
  const resting = () => speech.filter(s => s.text.includes('I am still here')).length
  await act(async () => vi.advanceTimersByTimeAsync(61000))
  expect(resting()).toBe(1)
  await say('What is the distance at 2 minutes?')
  expect(tutor).toHaveBeenCalledTimes(3)
  await say('Hey Drishti, what about four minutes?')
  expect(tutor).toHaveBeenCalledTimes(4)
  await act(async () => vi.advanceTimersByTimeAsync(61000))
  expect(resting()).toBe(1)
})

it('does not count the time the app itself is speaking', async () => {
  await say('Stop listening')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti, describe graph')
  speechSynthesis.speaking = true
  await act(async () => vi.advanceTimersByTimeAsync(70000))
  speechSynthesis.speaking = false
  await act(async () => vi.advanceTimersByTimeAsync(20000))
  await say('Play the graph')
  expect(audio).toHaveBeenCalledOnce()
})

it('uses a verified tutor reading as the starting point for the next control', async () => {
  tutor.mockResolvedValueOnce({kind:'reading',reading_x:4,reply:'At 4 minutes the distance is 2 kilometres.',level:0})
  await say('Give me a random reading')
  await say('The next one')
  expect(speech.at(-1).text).toContain('7 minutes')
  await say('What does that mean?')
  expect(speech.at(-1).text).toContain('4 minutes')
  expect(tutor).toHaveBeenCalledOnce()
})

it('rejects unsafe plans and keeps a spoken lesson change from deleting typed work', async () => {
  const lesson = find('.start select').value
  await act(async () => find('.live-chat input').click())
  vi.spyOn(api,'voiceIntent').mockResolvedValueOnce({steps:[{action:'play',lesson:0},{action:'clear answer',lesson:0}]})
  await say('Could you take care of things for me')
  expect(audio).not.toHaveBeenCalled()
  expect(tutor).not.toHaveBeenCalled()
  await act(async () => {
    const input = find('#answer')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input, 'my work')
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await say('Open lesson two')
  expect(find('.start select').value).toBe(lesson)
  expect(find('#answer').value).toBe('my work')
  expect(speech.at(-1).text).toContain('unsent answer')
})

it('guides exploration without revealing an answer or spending the hint before playback ends', async () => {
  await say('Can you show me where the bus stopped?')
  expect(speech.at(-1).text).toContain('Across')
  expect(audio).not.toHaveBeenCalled()
  await act(async () => speech.at(-1).onend())
  expect(audio).toHaveBeenCalledOnce()
  expect(tutor).not.toHaveBeenCalled()
  await act(async () => audio.mock.lastCall[0].onEnd())
  expect(tutor.mock.lastCall[0].answer).toBe('')
  expect(find('.turns').textContent).toContain('First clue')
})

it('routes typed lesson commands through the same handler and leaves the live microphone available', async () => {
  const lesson = find('.start select').value
  await act(async () => {
    const input = find('#answer')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input, 'Open lesson two')
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await act(async () => find('.answer button[type=submit]').click())
  expect(find('.start select').value).not.toBe(lesson)
  expect(find('.live-toggle').textContent).toContain('End live chat')
  await say('What about four?')
  expect(tutor.mock.lastCall[0].lessonId).toBe(find('.start select').value)
})

it('interrupts narration on interim pause and invalidates the queued graph and hint', async () => {
  await say('Walk me through this graph')
  const late = speech.at(-1).onend
  speechSynthesis.speaking = true
  await act(async () => vi.advanceTimersByTimeAsync(160))
  speechSynthesis.cancel.mockClear()
  await act(async () => current.onresult({results:[Object.assign([{transcript:'pause'}],{isFinal:false})]}))
  expect(speechSynthesis.cancel).toHaveBeenCalled()
  speechSynthesis.speaking = false
  await act(async () => {
    late()
    await vi.advanceTimersByTimeAsync(500)
  })
  expect(audio).not.toHaveBeenCalled()
  expect(tutor).not.toHaveBeenCalled()
  await say('Give me a random reading')
  expect(tutor).toHaveBeenCalledOnce()
})

it('stops a pending request without closing the conversation or speaking its late reply', async () => {
  let finish
  tutor.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await say('What about seven?')
  const signal = tutor.mock.lastCall[0].signal
  await say('Stop')
  expect(signal.aborted).toBe(true)
  await act(async () => finish({reply:'too late',level:1}))
  expect(find('.turns').textContent).not.toContain('too late')
  await say('What about four?')
  expect(tutor).toHaveBeenCalledTimes(2)
})

it('uses the manual interrupt to preserve the playhead and drop queued actions', async () => {
  vi.spyOn(AudioEngine.prototype,'stop').mockReturnValue(3.5)
  await say('Play it slowly then give me a hint')
  const stale = audio.mock.lastCall[0].onEnd
  await act(async () => find('.interrupt').click())
  await act(async () => stale())
  await say('Resume')
  expect(audio.mock.lastCall[0].fromX).toBe(3.5)
  expect(tutor).not.toHaveBeenCalled()
})

it('allows the wake phrase to interrupt an explanation and returns to normal input', async () => {
  await say('Explain the axes')
  speechSynthesis.speaking = true
  await act(async () => vi.advanceTimersByTimeAsync(160))
  speechSynthesis.cancel.mockImplementation(() => { speechSynthesis.speaking = false })
  await say('Hey Drishti')
  expect(speechSynthesis.speaking).toBe(false)
  expect(find('.live-toggle').textContent).toContain('End live chat')
  await say('What about four?')
  expect(tutor).toHaveBeenCalledOnce()
  expect(tutor.mock.lastCall[0].answer).toBe('What about four?')
})

it('compares a spoken pair without sending chat history, grading, or advancing hints', async () => {
  const intent = vi.spyOn(api,'voiceIntent')
  await act(async () => find('.live-chat input').click())
  tutor.mockResolvedValueOnce({kind:'reading',reading_x:4,reply:'At four.',level:0})
    .mockResolvedValueOnce({kind:'reading',reading_x:7,reply:'At seven.',level:0})
  await say('What about four minutes?')
  await say('And at seven?')
  expect(tutor.mock.lastCall[0].answer).toBe('at seven')
  expect(find('.turns').textContent).toContain('And at seven?')
  await say('Why are both the same?')
  const reply = speech.at(-1).text
  expect(reply).toContain('4 minutes, 2 kilometres')
  expect(reply).toContain('7 minutes, 2 kilometres')
  expect(reply).toContain('flat')
  expect(find('.turns').textContent).toContain(reply)
  await say('Repeat that')
  expect(speech.at(-1).text).toBe(reply)
  await say('What was the earlier reading?')
  expect(speech.at(-1).text).toBe('4 minutes, 2 kilometres')
  await say('Repeat that')
  expect(speech.at(-1).text).toBe('4 minutes, 2 kilometres')
  expect(intent).not.toHaveBeenCalled()
  expect(tutor).toHaveBeenCalledTimes(2)
  await say('Give me a hint')
  expect(tutor.mock.lastCall[0]).toMatchObject({answer:'',level:0})
})

it('uses the actual pair across non-adjacent points and clears it on request and lesson change', async () => {
  await say('First reading')
  await say('Last reading')
  await say('Why are both the same?')
  expect(speech.at(-1).text).toContain('0 minutes')
  expect(speech.at(-1).text).toContain('9 minutes')
  expect(speech.at(-1).text).toContain('larger than')
  await say('Forget those readings')
  await say('Compare them')
  expect(speech.at(-1).text).toContain('I need two')
  await say('First reading')
  await say('Next reading')
  await say('Open lesson two')
  await say('Compare them')
  expect(speech.at(-1).text).toContain('I need two')
  expect(tutor).not.toHaveBeenCalled()
})

it('starts from the student page and completes a lesson with speech alone after activation', async () => {
  await say('Stop listening')
  await act(async () => find('.dismiss').click())
  await act(async () => find('.start-lesson').click())
  expect(speech.at(-1).text).toContain('Can you hear me comfortably?')
  const original = find('.start select').value
  await say('List lessons')
  expect(speech.at(-1).text).toContain('more lessons')
  expect(speech.at(-1).text).not.toContain('4. ')
  await say('More lessons')
  expect(speech.at(-1).text).toContain('4. ')
  await say('Previous page')
  await say('Open lesson number two')
  expect(find('.start select').value).not.toBe(original)
  await say('Lesson one')
  expect(find('.start select').value).toBe(original)
  await say('Explain the axes')
  expect(speech.at(-1).text).toContain('Across')
  await say('Play the graph')
  await say('Pause')
  await say('Give me a hint')
  expect(tutor).toHaveBeenCalledOnce()
  await say("I'm ready to answer")
  expect(speech.at(-1).text).toContain('Say your answer now')
  await say('It stopped from four to six')
  expect(speech.at(-1).text).toContain('submit answer')
  await say('Try again')
  const correct = 'The bus stopped from 4 to 7 minutes because the distance stayed at 2 km'
  await say(correct)
  expect(find('#answer').value).toBe(correct)
  expect(tutor).toHaveBeenCalledOnce()
  tutor.mockResolvedValueOnce({reply:'Well done!', verdict:'correct', evidence_status:'verified', level:1})
  await say('Submit answer')
  expect(tutor.mock.lastCall[0]).toMatchObject({answer:correct, lessonId:original})
  expect(speech.at(-1).text).toContain('Lesson complete')
  await say('Next lesson')
  expect(find('.start select').value).not.toBe(original)
  await say('My progress')
  expect(speech.at(-1).text).toContain('this session: 1')
  await say('Stop listening')
  expect(find('.start-lesson')).toBeTruthy()
})

it('keeps dictated commands inert, and never marks an unverified response complete', async () => {
  await act(async () => find('.live-chat input').click())
  const intent = vi.spyOn(api,'voiceIntent')
  const lesson = find('.start select').value
  await say('I want to answer')
  await say('Open lesson two')
  expect(find('.start select').value).toBe(lesson)
  expect(find('#answer').value).toBe('Open lesson two')
  await say('Try again')
  await say('Cancel')
  expect(find('#answer').value).toBe('Open lesson two')
  expect(tutor).not.toHaveBeenCalled()
  expect(intent).not.toHaveBeenCalled()
  tutor.mockResolvedValueOnce({reply:'Check it', verdict:'correct',evidence_status:'not_checked',level:0})
  await say('Submit answer')
  await say('Submit answer')
  expect(tutor).toHaveBeenCalledOnce()
  await say('My progress')
  expect(speech.at(-1).text).toContain('this session: 0')
})

it('recovers to a spoken table when graph audio fails', async () => {
  audio.mockImplementationOnce(() => { throw new Error('audio blocked') })
  await say('Play the graph')
  expect(find('.readings')).toBeTruthy()
  expect(speech.at(-1).text).toContain('Table mode')
  await say('Next reading')
  expect(speech.at(-1).text).toContain('2 minutes')
  expect(tutor).not.toHaveBeenCalled()
})

async function startCompanion() {
  await say('Stop listening')
  await act(async () => find('.dismiss').click())
  await act(async () => find('.start-lesson').click())
}

it('checks comfort, teaches from the first point and keeps the requested pace until exit', async () => {
  await startCompanion()
  expect(find('.turns').textContent).toContain('Can you hear me comfortably?')
  await say("Yeah, but you're speaking a little fast.")
  expect(speech.at(-1).rate).toBeCloseTo(0.8)
  expect(speech.at(-1).text).toContain('How does this sound')
  await say('Yeah, this is fine.')
  expect(speech.at(-1).text).toContain('Have you used a graph before')
  await say("I don't even know what a graph is.")
  expect(speech.at(-1).text).toContain('The first reading is 0 minutes')
  await say('Next')
  expect(speech.at(-1).text).toContain('2 minutes')
  expect(speech.at(-1).rate).toBeCloseTo(0.8)
  expect(tutor).not.toHaveBeenCalled()
  await startCompanion()
  expect(speech.at(-1).rate).toBe(0.95)
})

it('waits silently, repeats on request and offers a walkthrough to a returning learner', async () => {
  await startCompanion()
  const count = speech.length
  await act(async () => vi.advanceTimersByTimeAsync(30000))
  expect(speech).toHaveLength(count)
  await say('Yes')
  await say('Say that again')
  expect(speech.at(-1).text).toContain('Have you used a graph')
  await say('I have')
  expect(speech.at(-1).text).toContain('When did bus A stop')
  await say('Yes please')
  expect(speech.at(-1).text).toContain('Across')
  expect(tutor).not.toHaveBeenCalled()
})

it('keeps volume issues out of grading and accepts a direct lesson request', async () => {
  await startCompanion()
  await say('No')
  expect(speech.at(-1).text).toContain('headphones')
  await say('Play the graph')
  expect(audio).toHaveBeenCalledOnce()
  expect(tutor).not.toHaveBeenCalled()
})

it.each(['Start a live chat', 'start chat', 'live chat'])('starts when a student says "%s"', async words => {
  await say('Stop listening')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti')
  await say(words)
  expect(find('.live-toggle').textContent).toContain('End live chat')
})

it.each(['Stop', 'and live chat', 'End chat'])('ends when a student says "%s", and voice control stays on', async words => {
  await say('Stop listening')
  await act(async () => find('.hands .primary').click())
  await say('Hey Drishti, start live chat')
  await say(words)
  expect(find('.live-toggle').textContent).toContain('Start live chat')
  expect(tutor).not.toHaveBeenCalled()
  expect(speech.at(-1).text).toContain('Voice control is still on')
  await say('Play the graph')
  expect(audio).toHaveBeenCalledOnce()
})

it('pauses a playing graph before "stop" can end the chat', async () => {
  vi.spyOn(AudioEngine.prototype, 'stop').mockReturnValue(2)
  await say('Play the graph')
  await say('Stop')
  expect(find('.live-toggle').textContent).toContain('End live chat')
  await say('Stop')
  expect(find('.live-toggle').textContent).toContain('Start live chat')
  // This chat was started with the button, so the microphone stays off.
  expect(find('.hands .mic-off')).toBeNull()
})

it('goes quiet when a student says "stop" over the app voice', async () => {
  tutor.mockImplementationOnce(async () => {
    speechSynthesis.speaking = true
    return { reply:'A long explanation', level:1 }
  })
  await say('Give me a random reading')
  await act(async () => vi.advanceTimersByTimeAsync(700))
  speechSynthesis.cancel.mockClear()
  await say('Stop')
  expect(speechSynthesis.cancel).toHaveBeenCalled()
  expect(find('.live-toggle').textContent).toContain('End live chat')
})
