import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { TEACHER, teacherMessage } from '../lib/teacherWords.js'
import TeacherPage from './TeacherPage.jsx'

export default function TeacherGate({ id, lang, judgeMode }) {
  const t = TEACHER[lang]
  const [session, setSession] = useState(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const generation = useRef(0)
  const focusAfterAuth = useRef(false)

  useEffect(() => {
    let live = true
    const refresh = () => {
      const version = ++generation.current
      api.teacherSession().then(
        (value) => { if (live && generation.current === version) setSession(value) },
        (err) => {
          if (live && generation.current === version) {
            setSession(null)
            setError(err.message)
          }
        },
      )
    }
    const expired = () => {
      generation.current += 1
      setSession({ configured: true, authenticated: false })
      setError('Sign in as a teacher first.')
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    window.addEventListener('drishti:teacher-session-expired', expired)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('drishti:teacher-session-expired', expired)
    }
  }, [])

  useEffect(() => {
    if (focusAfterAuth.current && session) {
      focusAfterAuth.current = false
      document.getElementById('main-content')?.focus()
    }
  }, [session])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    generation.current += 1
    try {
      const result = await api.teacherLogin(password)
      focusAfterAuth.current = true
      setSession(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setPassword('')
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    generation.current += 1
    try {
      const result = await api.teacherLogout()
      focusAfterAuth.current = true
      setSession(result)
    } catch (err) {
      setSession(null)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {session?.authenticated ? (
        <>
          <div className="teacher-session"><span role="status">{t.signedIn}</span><button type="button" disabled={busy} onClick={signOut}>{t.signOut}</button></div>
          <TeacherPage key={id ?? 'list'} id={id} lang={lang} judgeMode={judgeMode} />
        </>
      ) : (
        <main id="main-content" tabIndex={-1} className="app teacher">
          <section className="teacher-login" aria-labelledby="teacher-login-title">
            <h1 id="teacher-login-title">{t.signInTitle}</h1>
            <p>{t.signInHelp}</p>
            {session === null && !error && <p role="status">{t.loading}</p>}
            {session && !session.configured && <p role="alert" className="notice error">{t.authNotConfigured}</p>}
            {session?.configured && (
              <form onSubmit={submit}>
                <label className="field">
                  <span>{t.passwordLabel}</span>
                  <input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                <button type="submit" className="primary" disabled={busy}>{t.signIn}</button>
              </form>
            )}
            {error && <p role="alert" className="notice error">{teacherMessage(error, lang)}</p>}
            <p><a href="#/">{t.backStudent}</a></p>
          </section>
        </main>
      )}
    </>
  )
}
