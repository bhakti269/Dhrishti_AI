/**
 * Real Chromium smoke checks. No network services, real participants, or user's
 * browser profile: isolated temporary SQLite database and Chrome profile.
 * Run: npm run test:accessibility (Node >=22, Chrome installed, backend .venv).
 */
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolve(frontend, '..')
const backend = join(root, 'backend')
const work = mkdtempSync(join(tmpdir(), 'drishti-a11y-'))
const python = join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
const chrome = process.env.CHROME_BIN || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  join(process.env.PROGRAMFILES || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
].find(existsSync)
const children = []
let ws
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const password = randomBytes(24).toString('hex')
const passed = []
const SLOW = 60000 // limit for starting and stopping programs, which can be slow on a busy computer

async function until(fn, description, timeout = 15000) {
  const deadline = Date.now() + timeout
  let lastError
  while (Date.now() < deadline) {
    try {
      const result = await fn()
      if (result) return result
      lastError = undefined
    } catch (error) { lastError = error /* expected during startup or re-render */ }
    await sleep(80)
  }
  throw new Error(`Timed out: ${description}`, { cause: lastError })
}
async function port() {
  const listener = createServer()
  await new Promise((done) => listener.listen(0, '127.0.0.1', done))
  const value = listener.address().port
  await new Promise((done) => listener.close(done))
  return value
}
function launch(command, args, cwd, env = process.env) {
  const child = spawn(command, args, { cwd, env, stdio: 'ignore' })
  children.push(child)
  return child
}
const running = (child) => child.exitCode === null && child.signalCode === null
async function stop(child) {
  if (!running(child)) return
  // On Windows kill() ends one process and leaves its helpers (Chrome's crash
  // handler, for example) holding files open, so end the whole tree.
  if (process.platform === 'win32') {
    await promisify(execFile)('taskkill', ['/pid', String(child.pid), '/t', '/f']).catch(() => { /* already gone, or caught below */ })
  } else child.kill('SIGTERM')
  // Start the time limit only now: taskkill itself is slow on a busy computer.
  if (running(child)) await once(child, 'exit', { signal: AbortSignal.timeout(SLOW) })
}
async function cleanup() {
  ws?.close()
  const stopped = await Promise.allSettled(children.map(stop))
  // Windows can keep a file locked briefly after its process has gone.
  await rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  const failed = stopped.find(({ status }) => status === 'rejected')
  if (failed) throw failed.reason
}
function report(name) {
  passed.push(name)
  console.log(`PASS: ${name}`)
}

try {
  assert(chrome, 'Install Chrome or set CHROME_BIN')
  assert(existsSync(python), 'Run the project setup first')
  const bePort = await port()
  const fePort = await port()
  const base = `http://127.0.0.1:${fePort}`
  launch(python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(bePort)], backend, {
    ...process.env, GEMINI_API_KEY: '', DRISHTI_DATA_DIR: join(work, 'db'), DRISHTI_SEED_DEMO: '0',
    DRISHTI_EXTRACTOR: 'mock', DRISHTI_TUTOR: 'offline', DRISHTI_TEACHER_PASSWORD: password,
    DRISHTI_TEACHER_COOKIE_SECURE: '0', DRISHTI_ALLOWED_ORIGINS: base,
  })
  launch(process.execPath, [join(frontend, 'node_modules/vite/bin/vite.js'), '--strictPort', '--port', String(fePort)], frontend, {
    ...process.env, DRISHTI_TEACHER_PASSWORD: '', DRISHTI_TEMP_TEACHER_PASSWORD: '', GEMINI_API_KEY: '', DRISHTI_BACKEND_PORT: String(bePort),
  })
  await until(async () => (await fetch(base + '/api/health')).ok, 'local servers', SLOW)
  const profile = join(work, 'chrome')
  launch(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1280,900', 'about:blank'], root)
  const debugPort = await until(() => Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]), 'temporary Chrome', SLOW)
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((done, reject) => { ws.addEventListener('open', done, { once: true }); ws.addEventListener('error', reject, { once: true }) })
  let sequence = 0
  const pending = new Map()
  ws.addEventListener('message', ({ data }) => {
    const msg = JSON.parse(data)
    if (pending.has(msg.id)) {
      const { done, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : done(msg.result)
    }
  })
  const cdp = (method, params = {}) => new Promise((done, reject) => {
    const id = ++sequence
    pending.set(id, { done, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evalPage = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
    return result.result.value
  }
  const waitPage = (expression, description, timeout) => until(() => evalPage(expression), description, timeout)
  // Chrome presses a button or submits a form on Enter only when the key also types text.
  const key = async (key, code, vk, text) => {
    await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, text })
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
    await sleep(120)
  }
  const tab = () => key('Tab', 'Tab', 9)
  const enter = () => key('Enter', 'Enter', 13, '\r')
  const focus = (selector) => evalPage(`document.querySelector(${JSON.stringify(selector)}).focus(); true`)
  const click = async (selector) => { await focus(selector); await enter() }
  const select = (selector, value) => evalPage(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)
  const type = async (selector, text) => { await focus(selector); await cdp('Input.insertText', { text }) }
  const findButton = (text) => evalPage(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith(${JSON.stringify(text)})); if(!b)return false;b.focus();return true})()`)
  await cdp('Page.enable')
  await cdp('Accessibility.enable')
  await cdp('Page.navigate', { url: base + '/#/' })
  await waitPage('!!document.querySelector(".skip-link")', 'student root', SLOW)
  await tab()
  assert.equal(await evalPage('document.activeElement.className'), 'skip-link')
  await enter()
  assert.equal(await evalPage('document.activeElement.id'), 'main-content')
  report('Keyboard bypass is first focus and reaches main')
  assert(await findButton('Start guided practice'))
  await enter()
  await waitPage('document.activeElement.id==="practice-heading"', 'practice heading focus')
  assert(await evalPage('!!document.querySelector("progress[aria-label]")'))
  await focus('.player')
  await key('i', 'KeyI', 73)
  await waitPage('document.querySelector(".practice-feedback").textContent.includes("You tried")', 'practice info key')
  await tab()
  assert.notEqual(await evalPage('document.activeElement.className'), 'player')
  assert(await findButton('Exit practice'))
  await enter()
  await waitPage('!!document.querySelector(".start select")', 'return from practice')
  report('Guided practice focus, keyboard action, escape from player')
  await focus('.player')
  await key('v', 'KeyV', 86)
  await waitPage('document.querySelector(".player .status").getAttribute("aria-live")==="polite"', 'screen reader mode')
  await key('t', 'KeyT', 84)
  await waitPage('!!document.querySelector("table.readings caption")', 'table alternative')
  await key('ArrowRight', 'ArrowRight', 39)
  assert.equal(await evalPage('document.querySelector("tr[aria-current=true] td").textContent'), '2')
  const tree = await cdp('Accessibility.getFullAXTree')
  assert(tree.nodes.some((n) => n.role?.value === 'table'))
  assert(tree.nodes.some((n) => n.role?.value === 'columnheader' && n.name?.value?.includes('Time')))
  report('Screen-reader live status, spoken table, current row, Chromium accessibility tree')
  for (const lang of ['hi', 'kn', 'en']) {
    await select('header select', lang)
    await waitPage(`document.documentElement.lang===${JSON.stringify(lang)}`, `language ${lang}`)
    assert(await evalPage('!!document.querySelector("table.readings caption").textContent.trim()'))
  }
  report('Document language and localized table in English, Hindi and Kannada')
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 780, deviceScaleFactor: 1, mobile: false })
  for (const theme of ['light', 'dark']) {
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
    await sleep(200)
    const widths = await evalPage('({viewport:innerWidth,page:document.documentElement.scrollWidth})')
    assert(widths.page <= widths.viewport + 1, `${theme} overflow: ${JSON.stringify(widths)}`)
    const contrast = await evalPage(`(()=>{const s=getComputedStyle(document.documentElement);
      const lum=(v)=>{const h=s.getPropertyValue(v).trim().replace('#','');const rgb=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722};
      const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
      return [ratio('--text','--bg'),ratio('--text','--surface'),ratio('--muted','--surface'),ratio('--on-brand','--brand'),ratio('--accent','--surface')]})()`)
    assert(contrast.slice(0, 4).every((r) => r >= 4.5) && contrast[4] >= 3, `${theme} contrast: ${contrast}`)
  }
  report('320 CSS px reflow and representative light/dark text and focus contrast')
  await cdp('Emulation.clearDeviceMetricsOverride')
  await cdp('Emulation.setEmulatedMedia', { features: [] })
  await evalPage('location.hash="#/teacher";true')
  await waitPage('!!document.querySelector("input[type=password]")', 'teacher sign-in')
  assert.equal(await evalPage('document.querySelector("input[autocomplete=username]").value'), 'teacher')
  await type('input[type=password]', password)
  await enter()
  await waitPage(`!!document.querySelector('a[href="#/teacher/results"]')`, 'teacher session')
  const { root: dom } = await cdp('DOM.getDocument')
  const { nodeId } = await cdp('DOM.querySelector', { nodeId: dom.nodeId, selector: 'input[type=file]:not([capture])' })
  await cdp('DOM.setFileInputFiles', { nodeId, files: [join(backend, 'samples/bus-a.png')] })
  await waitPage('!!document.querySelector(".capture .quality.ready") && !!document.querySelector(".teacher form button[type=submit]:enabled")', 'sample capture')
  await click('.teacher form button[type=submit]')
  await waitPage('document.querySelectorAll(".table-dot").length === 5', 'five projected readings')
  await click('#projection-2')
  assert(await evalPage('document.activeElement === document.querySelector("tbody tr:nth-child(3) input")'))
  await focus('tbody tr:nth-child(4) input')
  assert(await evalPage('document.querySelector("#projection-3").hasAttribute("aria-current")'))
  await select('.photo-tools select', '2')
  await waitPage('document.querySelector(".photo-plane").style.width === "200%"', 'photo zoom')
  assert(await evalPage(`[...document.querySelectorAll('.table-dot')].every((button, i) => {
    const a = button.getBoundingClientRect()
    const b = document.querySelectorAll('.photo-dot')[i].getBoundingClientRect()
    return Math.abs(a.x+a.width/2-b.x-b.width/2)<4 && Math.abs(a.y+a.height/2-b.y-b.height/2)<4
  })`))
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 780, deviceScaleFactor: 1, mobile: false })
  await sleep(200)
  assert(await evalPage('document.querySelector(".compare").getBoundingClientRect().right <= innerWidth'))
  await cdp('Emulation.clearDeviceMetricsOverride')
  report('Teacher photo upload, zoomed marker alignment, keyboard row navigation and narrow photo layout')
  await click('a[href="#/teacher/results"]')
  await waitPage('!!document.querySelector(".evidence-card")', 'participant evidence')
  assert(await evalPage('document.querySelector(".evidence-card").textContent.includes("Evidence incomplete")'))
  assert(await evalPage('document.querySelector(".evidence-card").textContent.includes("0/15")'))
  report('Protected evidence dashboard starts empty; no sample participant claims')
  await evalPage('location.hash="#/";true')
  await waitPage('!!document.querySelector(".pilot-setup summary")', 'pilot setup')
  await click('.pilot-setup summary')
  await type('.pilot-setup input:not([type])', 'L1')
  await select('.pilot-setup select', 'participant')
  await waitPage('!!document.querySelector(".pilot-setup input[type=checkbox]")', 'consent control')
  assert(await evalPage('document.querySelector(".pilot-setup button[type=submit]").disabled'))
  await focus('.pilot-setup input[type=checkbox]')
  await key(' ', 'Space', 32)
  await click('.pilot-setup button[type=submit]')
  await waitPage('!!document.querySelector(".pilot-bar")', 'synthetic isolated task')
  assert(await evalPage('!!document.querySelector("table.readings") && !document.querySelector(".mic") && !document.querySelector(".turns")'))
  await type('#answer', 'Synthetic browser test only')
  await click('.answer button[type=submit]')
  await waitPage('!document.querySelector(".pilot-bar")', 'synthetic task finish')
  report('Participant consent gate, assigned baseline, typing-only and finish (synthetic isolated DB)')
  console.log(`Accessibility smoke: ${passed.length} checks passed. Not a screen-reader or participant certification.`)
} finally {
  // Report a cleanup problem without replacing the error that stopped the checks.
  try {
    await cleanup()
  } catch (error) {
    console.error('Cleanup failed:', error)
    process.exitCode = 1
  }
}
