import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { TEACHER, teacherMessage } from '../lib/teacherWords.js'

import { ROLES, accountCopy, roleName } from '../lib/accountWords.js'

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
    <section className="auth-intro"><div className="auth-orb" aria-hidden="true">✦</div><h1>{t.title}</h1><p>{t.subtitle}</p></section>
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

function RoleSelect({ value, onChange, lang }) {
  return <select value={value} onChange={e => onChange(e.target.value)}>{ROLES.map(role => <option key={role} value={role}>{roleName(role, lang)}</option>)}</select>
}

function AccountRow({ user, currentUser, lang, onSave }) {
  const t = accountCopy(lang)
  const [role, setRole] = useState(user.role)
  const [active, setActive] = useState(user.active)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const locked = user.managed || currentUser.username === user.username
  return <form className="account-row" onSubmit={async e => { e.preventDefault(); setBusy(true); try { await onSave(user.username, { role, active, password: password || null }); setPassword('') } finally { setBusy(false) } }}>
    <div><strong>{user.username}</strong><p className="hint-text">{roleName(user.role, lang)}{!user.active ? ' · Inactive' : ''}</p></div>
    {locked ? <p>{user.managed ? t.managed : currentUser.username}</p> : <>
      <label className="field"><span>{t.role}</span><RoleSelect lang={lang} value={role} onChange={setRole} /></label>
      <label className="choice"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />{t.active}</label>
      <label className="field"><span>{t.reset}</span><input type="password" autoComplete="new-password" minLength={12} maxLength={256} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <button disabled={busy}>{t.save}</button>
    </>}
  </form>
}
export function AdminPage({ lang, user }) {
  const t = accountCopy(lang)
  const [users, setUsers] = useState([])
  const [form, setForm] = useState({ username: '', role: 'student', password: '' })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { let live = true; api.accounts().then(rows => live && setUsers(rows), err => live && setError(err.message)); return () => { live = false } }, [])
  async function create(e) {
    e.preventDefault(); setBusy(true); setError(''); setNote('')
    try { const added = await api.createAccount(form); setUsers(rows => [...rows, added]); setForm({ username: '', role: 'student', password: '' }); setNote(t.created) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function save(username, updates) {
    setError(''); setNote('')
    try { const updated = await api.updateAccount(username, updates); setUsers(rows => rows.map(row => row.username === username ? updated : row)); setNote(t.updated) }
    catch (err) { setError(err.message) }
  }
  return <main className="app teacher" id="main-content" tabIndex={-1}>
    <header className="page-head"><h1>{t.accounts}</h1></header>
    <section className="account-card"><h2>{t.create}</h2>
      <form className="account-create" onSubmit={create}>
        <label className="field"><span>{t.username}</span><input required minLength={3} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{2,39}" value={form.username} onChange={e => setForm({...form, username: e.target.value})} /></label>
        <label className="field"><span>{t.role}</span><RoleSelect lang={lang} value={form.role} onChange={role => setForm({...form, role})} /></label>
        <label className="field"><span>{t.password}</span><input required type="password" autoComplete="new-password" minLength={12} maxLength={256} value={form.password} onChange={e => setForm({...form, password: e.target.value})} /></label>
        <button className="primary" disabled={busy}>{t.create}</button>
      </form>
    </section>
    <p role="status">{note}</p>{error && <p role="alert" className="notice error">{error}</p>}
    <section className="account-card" aria-label={t.accounts}>{users.map(row => <AccountRow key={row.username} user={row} currentUser={user} lang={lang} onSave={save} />)}</section>
  </main>
}
