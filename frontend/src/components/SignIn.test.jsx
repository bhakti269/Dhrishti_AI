// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { SignIn } from './AccountPage.jsx'

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['en', 'Show password', 'Hide password'],
  ['hi', 'पासवर्ड दिखाएँ', 'पासवर्ड छिपाएँ'],
  ['kn', 'ಪಾಸ್‌ವರ್ಡ್ ತೋರಿಸಿ', 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆಮಾಡಿ'],
])('shows and hides the password in %s, and hides it after an attempt', async (lang, show, hide) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const onLogin = vi.fn().mockRejectedValue(new Error('Incorrect username or password.'))
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<SignIn lang={lang} session={{ configured: true }} onLogin={onLogin} defaultUsername="teacher" />))
  const input = document.querySelector('#login-password')
  const button = document.querySelector('.password-row button')
  expect([input.type, button.textContent]).toEqual(['password', show])
  await act(async () => button.click())
  expect([input.type, button.textContent]).toEqual(['text', hide])
  expect(onLogin).not.toHaveBeenCalled() // the button must not send the form
  await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(onLogin).toHaveBeenCalledOnce()
  expect(input.type).toBe('password')
  await act(async () => root.unmount())
})
