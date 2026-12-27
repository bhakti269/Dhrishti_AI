// Calls to the backend. In development Vite passes /api/... to it
// (see vite.config.js).

const BASE = '/api'

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(BASE + path, options)
  } catch {
    throw new Error('Cannot reach the backend. Is it running?')
  }
  if (!response.ok) {
    let detail =
      response.status >= 500
        ? `The backend is not running, or it had an error (${response.status}).`
        : `The backend answered ${response.status}.`
    try {
      const body = await response.json()
      if (typeof body.detail === 'string') detail = body.detail
      else if (Array.isArray(body.detail)) detail = body.detail.map((d) => d.msg).join(' ')
    } catch {
      // keep the plain message
    }
    if (response.status === 401 && !['/teacher/login', '/auth/login'].includes(path)) {
      window.dispatchEvent(new Event('drishti:teacher-session-expired'))
    }
    const error = new Error(detail)
    error.status = response.status
    throw error
  }
  if (options.raw || response.status === 204) return null
  if (options.sound) return response.blob()
  return response.json()
}

function sendJson(method, path, body, options = {}) {
  return request(path, {
    ...options,
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export const api = {
  health: () => request('/health'),
  session: () => request('/auth/session'),
  login: (username, password) => sendJson('POST', '/auth/login', { username, password }),
  logout: () => sendJson('POST', '/auth/logout', {}),
  accounts: () => request('/auth/users'),
  createAccount: (body) => sendJson('POST', '/auth/users', body),
  updateAccount: (username, body) => sendJson('PUT', '/auth/users/' + encodeURIComponent(username), body),
  voiceStatus: () => request('/voice/status'),
  transcribe(blob, lang, signal, mode, commands) {
    const form = new FormData()
    form.append('file', blob, 'recording')
    form.append('lang', lang)
    form.append('mode', mode)
    form.append('commands', String(commands))
    return request('/voice/transcribe', { method: 'POST', body: form, signal })
  },
  teacherSession: () => request('/teacher/session'),
  teacherLogin: (password) => sendJson('POST', '/teacher/login', { password }),
  teacherLogout: () => sendJson('POST', '/teacher/logout', {}),
  lessons: () => request('/lessons'),
  graphs: () => request('/graphs'),
  graph: (id) => request(`/graphs/${id}`),
  imageUrl: (id) => `${BASE}/graphs/${id}/image`,
  checkCapture(file, crop, signal) {
    const form = new FormData()
    form.append('file', file)
    for (const [key, value] of Object.entries(crop)) form.append(key, value)
    return request('/graphs/quality', { method: 'POST', body: form, signal })
  },
  upload(file, question, crop = {}, confirmed = false) {
    const form = new FormData()
    form.append('file', file)
    form.append('question', question)
    for (const [key, value] of Object.entries(crop)) form.append(key, value)
    form.append('quality_confirmed', String(confirmed))
    return request('/graphs', { method: 'POST', body: form })
  },
  save: (id, edit) => sendJson('PUT', `/graphs/${id}`, edit),
  readAgain: (id, revision) => sendJson('POST', `/graphs/${id}/read-again`, { revision }),
  lock: (id, revision) => sendJson('POST', `/graphs/${id}/lock`, { confirmed: true, revision }),
  unlock: (id, revision) => sendJson('POST', `/graphs/${id}/unlock`, { revision }),
  deleteGraph: (id, revision) => request(`/graphs/${id}?revision=${revision}`, { method: 'DELETE', raw: true }),
}

// One tutor turn. An empty answer asks for a hint. Send only the latest text,
// not prior turns. The attempt id is only used by the school backend.
api.tutorTurn = ({ lessonId, lessonRevision = null, lang, answer, level, attemptId = null }) =>
  sendJson('POST', '/tutor/turn', { lesson_id: lessonId, lesson_revision: lessonRevision, lang, answer, level, attempt_id: attemptId })

// A text spoken by the backend's own voice, for languages the browser cannot speak.
api.speech = (text, lang) => sendJson('POST', '/speech', { text, lang }, { sound: true })

// Pilot study. A learner is a code like "L3", never a name.
api.startAttempt = ({ learner, lessonId, lessonRevision = null, condition, coaching, lang, source = "rehearsal", consentConfirmed = false }) =>
  sendJson('POST', '/attempts', { learner, lesson_id: lessonId, lesson_revision: lessonRevision, condition, coaching, lang, source, consent_confirmed: consentConfirmed })
api.studyPlan = (learner) => request(`/attempts/plan/${encodeURIComponent(learner)}`)
api.logEvents = (id, events, batchId) => sendJson('POST', `/attempts/${id}/events`, { events, batch_id: batchId })
api.finishAttempt = (id, finalAnswer) => sendJson('POST', `/attempts/${id}/finish`, { final_answer: finalAnswer })
api.attempts = () => request('/attempts')
api.summary = (source = 'participant') => request(`/attempts/summary?source=${source}`)
api.attemptEvents = (id) => request(`/attempts/${id}/events`)
api.markAttempt = (id, mark) => sendJson('PUT', `/attempts/${id}/mark`, mark)
api.deleteAttempt = (id) => request(`/attempts/${id}`, { method: 'DELETE', raw: true })
api.deleteAllAttempts = () => sendJson('POST', '/attempts/delete-all', { confirmed: true })
api.exportUrl = (source) => `${BASE}/attempts/export.csv?source=${source}`
