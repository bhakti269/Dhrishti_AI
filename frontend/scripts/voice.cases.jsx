import { readFileSync, writeFileSync } from 'node:fs'
import { env } from 'node:process'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { it, vi } from 'vitest'
import App from '../src/App.jsx'
import { AudioEngine } from '../src/lib/audioEngine.js'
import { api } from '../src/lib/api.js'
import { GRAPHS } from '../src/data/graphs.js'
import { describeGraph, describePoint } from '../src/lib/words.js'
import { speak } from '../src/lib/speech.js'

// Run each phrase on a fresh student page. Observe effects, never the parser's
// prediction. Complete queued narration and graph callbacks in playback order.
async function observe({group, lang, text, prompt}) {
  let mic, active = false
  const events = [], queue = []
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const find = selector => host.querySelector(selector)
  const click = selector => act(async () => find(selector).click())
  const advance = ms => act(async () => vi.advanceTimersByTimeAsync(ms))
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('SpeechRecognition', class {
    start() { mic = this }
    stop() {}
    abort() { mic = null }
  })
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text } })
  const spoken = new Map()
  for (const [i, g] of GRAPHS.entries()) {
    spoken.set(describeGraph(g, lang),'axes')
    spoken.set(g.question[lang],'question')
    spoken.set(g.title[lang] + '. ' + g.question[lang], 'lesson'+(i+1))
    spoken.set(describePoint(g.points[1],g,lang),'next')
    spoken.set(describePoint(g.points.at(-1),g,lang),'last')
  }
  vi.stubGlobal('speechSynthesis', {
    speaking:false, getVoices:() => [{lang:lang+'-IN',localService:true}],
    cancel() { if (this.speaking) events.push('interrupt'); this.speaking = false },
    speak(u) {
      if (spoken.has(u.text)) events.push(spoken.get(u.text))
      else if (group === 'safety' || group === 'echo') events.push('speech')
      if (u.onend) queue.push(u.onend)
    },
  })
  vi.spyOn(api,'lessons').mockResolvedValue([])
  vi.spyOn(api,'tutorTurn').mockImplementation(async request => {
    events.push(request.answer ? 'tutor' : 'hint')
    return {reply:'Benchmark response', level:1}
  })
  vi.spyOn(AudioEngine.prototype,'play').mockImplementation(options => {
    active = true
    const graph = GRAPHS.find(g => g.id === find('.start select').value)
    if (options.secondsPerUnit * graph.x_axis.tick_step > 1.5) events.push('slow')
    events.push('play')
    queue.push(() => { active = false; options.onEnd() })
  })
  vi.spyOn(AudioEngine.prototype,'stop').mockImplementation(() => {
    if (!active) return null
    events.push('pause')
    active = false
    return 2
  })
  async function say(words) {
    if (!mic) throw new Error('Microphone unavailable in harness')
    const current = mic
    await act(async () => {
      current.onresult({results:[Object.assign([{transcript:words}],{isFinal:true})]})
      current.onend()
    })
    await advance(450)
  }
  try {
    const store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: key => store.delete(key),
    })
    await act(async () => root.render(<App lang={lang} setLang={() => events.push('language')} studentChange={{current:null}} health={{tutor:'offline'}} />))
    if (group === 'safety') {
      await click('.hands .primary')
    } else {
      await click('.launcher')
      await click('.live-toggle')
    }
    if (group === 'pause') {
      await say('play')
      if (!active) throw new Error('Graph playback did not start')
    }
    if (group === 'echo') {
      speak(prompt,lang)
      speechSynthesis.speaking = true
      await advance(240)
    }
    queue.length = 0
    events.length = 0
    if (text) await say(text)
    for (let i=0; queue.length && i<12; i++) {
      const finish = queue.shift()
      await act(async () => { finish() })
      await advance(500)
    }
    if (queue.length) throw new Error('Runaway sequence')
    if (find('.readings')) events.push('table')
    if (find('#answer')?.value) events.push('draft')
    if (group === 'safety' && !find('#assistant').hidden) events.push('opened')
    if (group === 'echo' && !find('.live-status')) events.push('ended')
    if (find('.start select').value !== GRAPHS[0].id && !events.some(e => e.startsWith('lesson'))) events.push('changed lesson')
    return events.join(',') || 'ignore'
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
}

it('records observed outcomes for the benchmark runner', async () => {
  const cases = JSON.parse(readFileSync(env.VOICE_INPUT, 'utf8'))
  const observed = []
  for (const item of cases) observed.push(await observe(item))
  writeFileSync(env.VOICE_OUTPUT, JSON.stringify(observed))
})
