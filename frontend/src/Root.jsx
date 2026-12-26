import { useEffect, useRef, useState } from 'react'
import App from './App.jsx'
import { api } from './lib/api.js'
import RuntimeStatus from './components/RuntimeStatus.jsx'
import TeacherGate from './components/TeacherGate.jsx'
import { LANGUAGES, UI } from './lib/words.js'
import { TEACHER } from './lib/teacherWords.js'
import { loadPreferredLanguage, savePreferredLanguage } from './lib/practice.js'
import './Teacher.css'

// Two pages, chosen by the address:
//   #/              the student's graph player
//   #/teacher       upload and review graphs
//   #/teacher/<id>  review one graph
//   #/teacher/results  pilot results
function readHash() {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/')
  return { page: parts[0] === 'teacher' ? 'teacher' : 'student', id: parts[1] || null }
}

export default function Root() {
  const [health, setHealth] = useState(undefined)
  const [route, setRoute] = useState(readHash)
  const previousRoute = useRef(route)
  // One language for both pages, so it stays the same when you switch page.
  const [lang, setLang] = useState(loadPreferredLanguage)
  // While the student page is open it changes the language itself, because it
  // also says the new language aloud (and logs it in a pilot session).
  const studentChange = useRef(null)
  const changeLang = (next) => (studentChange.current ?? setLang)(next)
  const t = UI[lang]

  useEffect(() => {
    let live = true
    let generation = 0
    const refresh = () => {
      const current = ++generation
      api.health().then(
        (value) => { if (live && current === generation) setHealth(value) },
        () => { if (live && current === generation) setHealth(null) },
      )
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    const update = () => {
      setRoute(readHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    if (previousRoute.current.page !== route.page || previousRoute.current.id !== route.id) {
      previousRoute.current = route
      document.getElementById('main-content')?.focus()
    }
  }, [route])

  useEffect(() => {
    document.documentElement.lang = lang // so a screen reader uses the right voice
    savePreferredLanguage(lang)
  }, [lang])

  return (
    <>
      <button className="skip-link" type="button" onClick={() => document.getElementById('main-content')?.focus()}>{TEACHER[lang].skipToContent}</button>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/">
            <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
              <path d="M3 16h4l3-7 4 14 4-18 4 15 3-4h4" />
            </svg>
            <span>Drishti AI</span>
          </a>
          <nav className="modes" aria-label={t.navLabel}>
            <a href="#/" aria-current={route.page === 'student' ? 'page' : undefined}>
              {t.navStudent}
            </a>
            <a href="#/teacher" aria-current={route.page === 'teacher' ? 'page' : undefined}>
              {t.navTeacher}
            </a>
          </nav>
          <label className="field language">
            <span>
              {t.language}
            </span>
            <select value={lang} onChange={(e) => changeLang(e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} lang={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <RuntimeStatus health={health} lang={lang} />
      {route.page === 'teacher' ? (
        <TeacherGate id={route.id} lang={lang} judgeMode={health?.judge_mode} />
      ) : (
        <App lang={lang} setLang={setLang} studentChange={studentChange} health={health} />
      )}
    </>
  )
}
