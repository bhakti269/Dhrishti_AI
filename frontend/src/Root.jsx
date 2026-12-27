import { useEffect, useRef, useState } from 'react'
import App from './App.jsx'
import { api } from './lib/api.js'
import RuntimeStatus from './components/RuntimeStatus.jsx'
import TeacherPage from './components/TeacherPage.jsx'
import { SignIn, AdminPage, Forbidden } from './components/AccountPage.jsx'
import { LANGUAGES, UI } from './lib/words.js'
import { TEACHER } from './lib/teacherWords.js'
import { loadPreferredLanguage, savePreferredLanguage } from './lib/practice.js'
import { accountCopy, roleName } from './lib/accountWords.js'
import './Teacher.css'
import './Sky.css'

// Hash routes include login, admin and the following learning workspaces:
//   #/              the student's graph player
//   #/teacher       upload and review graphs
//   #/teacher/<id>  review one graph
//   #/teacher/results  pilot results
function readHash() {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/')
  return { page: ['teacher', 'admin', 'login'].includes(parts[0]) ? parts[0] : 'student', id: parts[1] || null }
}

export default function Root() {
  const [health, setHealth] = useState(undefined)
  const [session, setSession] = useState(undefined)
  const [voiceMode, setVoiceMode] = useState(null)
  const [accountError, setAccountError] = useState('')
  const sessionVersion = useRef(0)
  const refreshSession = () => {
    const version = ++sessionVersion.current
    api.session().then(value => { if (version === sessionVersion.current) setSession(value) }, () => { if (version === sessionVersion.current) setSession(null) })
  }
  const [route, setRoute] = useState(readHash)
  const previousRoute = useRef(route)
  // One language for both pages, so it stays the same when you switch page.
  const [lang, setLang] = useState(loadPreferredLanguage)
  // While the student page is open it changes the language itself, because it
  // also says the new language aloud (and logs it in a pilot session).
  const studentChange = useRef(null)
  const changeLang = (next) => (studentChange.current ?? setLang)(next)
  const t = UI[lang]
  const user = session?.user
  const canTeach = user?.role === 'teacher' || user?.role === 'admin'
  const accounts = accountCopy(lang)
  const refreshRef = useRef(refreshSession)
  useEffect(() => { refreshRef.current = refreshSession })
  useEffect(() => {
    const refresh = () => refreshRef.current()
    refresh()
    const timer = setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    window.addEventListener('drishti:teacher-session-expired', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('drishti:teacher-session-expired', refresh) }
  }, [])
  async function signIn(username, password) {
    ++sessionVersion.current
    const value = await api.login(username, password)
    ++sessionVersion.current
    setSession(value)
    const destination = value.user.role === 'admin' ? '#/admin' : value.user.role === 'teacher' ? '#/teacher' : '#/'
    if (route.page === 'login' || (route.page === 'teacher' && value.user.role === 'student') || route.page === 'admin') window.location.hash = destination
    else requestAnimationFrame(() => document.getElementById('main-content')?.focus())
  }
  async function signOut() {
    ++sessionVersion.current
    setAccountError('')
    try { const next = await api.logout(); ++sessionVersion.current; setSession(next); window.location.hash = '#/' }
    catch { setAccountError('Sign out failed. Try again.'); refreshSession() }
  }

  useEffect(() => {
    let live = true
    let generation = 0
    const refresh = () => {
      const current = ++generation
      api.voiceStatus().then(value => { if (live && current === generation) setVoiceMode(value.mode) }, () => { if (live && current === generation) setVoiceMode(null) })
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
            {(!user || canTeach) && <a href="#/teacher" aria-current={route.page === 'teacher' ? 'page' : undefined}>{t.navTeacher}</a>}
            {user?.role === 'admin' && <a href="#/admin" aria-current={route.page === 'admin' ? 'page' : undefined}>{accounts.accounts}</a>}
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
          <div className="account-nav">{user ? <><span className="account-name">{user.username} · {roleName(user.role, lang)}</span><button onClick={signOut}>{accounts.signOut}</button></> : <a className="account-signin" href="#/login">{accounts.signIn}</a>}</div>
        </div>
      </header>
      <RuntimeStatus health={health} lang={lang} />
      {accountError && <p role="alert">{accountError}</p>}
      {route.page === 'student' ? <App lang={lang} setLang={setLang} studentChange={studentChange} health={health} voiceMode={voiceMode} canTeach={canTeach} accountName={user?.username} /> :
        route.page === 'teacher' && canTeach ? <TeacherPage key={route.id ?? 'list'} id={route.id} lang={lang} judgeMode={health?.judge_mode} /> :
        route.page === 'admin' && user?.role === 'admin' ? <AdminPage lang={lang} user={user} /> :
        user && route.page !== 'login' ? <Forbidden lang={lang} /> :
        <SignIn key={route.page} lang={lang} session={session} onLogin={signIn} onRefresh={refreshSession} defaultUsername={route.page === 'teacher' ? 'teacher' : route.page === 'admin' ? 'admin' : ''} />}
    </>
  )
}
