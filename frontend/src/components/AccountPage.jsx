import { useState } from 'react'
import { TEACHER, teacherMessage } from '../lib/teacherWords.js'

import { accountCopy } from '../lib/accountWords.js'

export function SignIn({ lang, session, onLogin, defaultUsername = '', onRefresh }) {
  const t = accountCopy(lang)
  const old = TEACHER[lang]
  const [username, setUsername] = useState(defaultUsername)
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false) // the password as readable text
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try { await onLogin(username, password) }
    catch (err) { setError(teacherMessage(err.message, lang)) }
    finally { setPassword(''); setVisible(false); setBusy(false) }
  }
  return <main id="main-content" className="app auth-page" tabIndex={-1}>
    <section className="auth-intro"><img className="auth-logo" src="/logo.png" alt="" width="112" height="112" /><h1>{t.title}</h1><p>{t.subtitle}</p></section>
    <section className="teacher-login" aria-labelledby="login-heading">
      <div className="login-title">
        <svg className="login-lock" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
          <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5M12 14.5v2.5" />
        </svg>
        <h2 id="login-heading">{t.signIn}</h2>
      </div>
      {session === undefined && <p role="status">{old.loading}</p>}
      {session === null && <button onClick={onRefresh}>{old.loading} · Refresh</button>}
      {session && !session.configured && <p className="notice error" role="alert">{old.authNotConfigured}</p>}
      {session?.configured && <form onSubmit={submit}>
        <label className="field"><span>{t.username}</span><input autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} required maxLength={40} /></label>
        <div className="password-field">
          <label htmlFor="login-password">{{en:'Password', hi:'पासवर्ड', kn:'ಪಾಸ್‌ವರ್ಡ್'}[lang]}</label>
          <div className="password-row">
            <input id="login-password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required maxLength={256} />
            <button type="button" aria-controls="login-password" onClick={() => setVisible(v => !v)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {visible && <path d="M4 20 20 4" />}
              </svg>
              {visible ? old.hidePassword : old.showPassword}
            </button>
          </div>
        </div>
        <button className="primary" disabled={busy}>{t.signIn}</button>
      </form>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <p><a href="#/">{old.backStudent}</a></p>
    </section>
  </main>
}

export function Forbidden({ lang }) {
  return <main id="main-content" tabIndex={-1} className="app"><section className="teacher-login"><h1>{accountCopy(lang).denied}</h1><a href="#/">{TEACHER[lang].backStudent}</a></section></main>
}
