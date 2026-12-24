import { useEffect, useState } from 'react'
import App from './App.jsx'
import TeacherPage from './components/TeacherPage.jsx'
import { TEACHER } from './lib/teacherWords.js'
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
  const [route, setRoute] = useState(readHash)
  // One language for both pages, so it stays the same when you switch page.
  const [lang, setLang] = useState('en')
  const t = TEACHER[lang]

  useEffect(() => {
    const update = () => setRoute(readHash())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang // so a screen reader uses the right voice
  }, [lang])

  return (
    <>
      <header className="topbar">
        <div className={route.page === 'teacher' ? 'topbar-inner teacher-width' : 'topbar-inner'}>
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
        </div>
      </header>
      {route.page === 'teacher' ? (
        <TeacherPage key={route.id ?? 'list'} id={route.id} lang={lang} setLang={setLang} />
      ) : (
        <App lang={lang} setLang={setLang} />
      )}
    </>
  )
}
