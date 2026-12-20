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
    throw new Error(detail)
  }
  return response.json()
}

function sendJson(method, path, body) {
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export const api = {
  health: () => request('/health'),
  lessons: () => request('/lessons'),
  graphs: () => request('/graphs'),
  graph: (id) => request(`/graphs/${id}`),
  imageUrl: (id) => `${BASE}/graphs/${id}/image`,
  upload(file, question) {
    const form = new FormData()
    form.append('file', file)
    form.append('question', question)
    return request('/graphs', { method: 'POST', body: form })
  },
  save: (id, edit) => sendJson('PUT', `/graphs/${id}`, edit),
  readAgain: (id) => request(`/graphs/${id}/read-again`, { method: 'POST' }),
  lock: (id) => sendJson('POST', `/graphs/${id}/lock`, { confirmed: true }),
  unlock: (id) => request(`/graphs/${id}/unlock`, { method: 'POST' }),
}

// One tutor turn. An empty answer asks for a hint. Nothing that names the
// student is sent: only the lesson id, the answer text and the conversation.
api.tutorTurn = ({ lessonId, lang, answer, history, level }) =>
  sendJson('POST', '/tutor/turn', { lesson_id: lessonId, lang, answer, history, level })
