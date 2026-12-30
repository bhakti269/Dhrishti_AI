// What the app says when the Tab key reaches a control, for students who do not
// use a screen reader. A screen reader does this itself (app voice is off then).

const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim()

// The words on a control, without the key names and pictures drawn on it.
function words(element) {
  if (!element) return ''
  const copy = element.cloneNode(true)
  copy.querySelectorAll('kbd, select, input, [aria-hidden="true"]').forEach((part) => part.remove())
  return clean(copy.textContent)
}

export function controlName(element, t) {
  const say = (...parts) => parts.filter(Boolean).join('. ')
  const label = clean(element.getAttribute('aria-label')) || words(element.labels?.[0])
  const { roles } = t
  switch (element.tagName) {
    case 'SELECT':
      return say(label, clean(element.selectedOptions[0]?.textContent), roles.list)
    case 'INPUT':
      if (element.id === 'answer') return say(label, element.value && t.draftSays(element.value), t.answerHelp)
      if (element.type === 'checkbox' || element.type === 'radio') return say(label, element.checked ? roles.ticked : roles.notTicked)
      return say(label, element.value, roles.box)
    case 'A':
      return say(label || words(element), roles.link)
    case 'SUMMARY':
      return say(words(element), element.parentElement.open ? roles.open : roles.closed)
    case 'BUTTON':
      return say(label || words(element), roles.button)
    default:
      return label
  }
}
