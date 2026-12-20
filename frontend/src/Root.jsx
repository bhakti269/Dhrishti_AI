import { useEffect, useState } from 'react'
import App from './App.jsx'
import TeacherPage from './components/TeacherPage.jsx'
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

  useEffect(() => {
    const update = () => setRoute(readHash())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  return (
    <>
      <nav className="modes" aria-label="Pages">
        <a href="#/" aria-current={route.page === 'student' ? 'page' : undefined}>
          Student
        </a>
        <a href="#/teacher" aria-current={route.page === 'teacher' ? 'page' : undefined}>
          Teacher
        </a>
      </nav>
      {route.page === 'teacher' ? <TeacherPage key={route.id ?? 'list'} id={route.id} /> : <App />}
    </>
  )
}
