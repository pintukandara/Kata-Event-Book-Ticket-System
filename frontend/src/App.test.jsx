// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import axios from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const credentials = { username: 'alex-guest', password: 'example-password' }

function enterCredentials() {
  fireEvent.change(screen.getByLabelText('Username'), {
    target: { value: credentials.username },
  })
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: credentials.password },
  })
}

test('signs in through the Django login endpoint and can sign out', async () => {
  const post = vi.spyOn(axios, 'post').mockResolvedValueOnce({
    data: { access: 'sample-access-token', refresh: 'sample-refresh-token' },
  })
  render(<App />)

  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(post).toHaveBeenCalledWith('/api/auth/login', credentials, expect.any(Object))
  expect((await screen.findByRole('status')).textContent).toContain('alex-guest')

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  expect(screen.getByLabelText('Password').value).toBe('')
})

test('explains invalid credentials and lets the user retry', async () => {
  const post = vi.spyOn(axios, 'post')
    .mockRejectedValueOnce(new axios.AxiosError('Unauthorized', null, null, null, {
      status: 401,
    }))
    .mockResolvedValueOnce({ data: { access: 'sample-access-token' } })
  render(<App />)

  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Incorrect username or password.')
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(post).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('status')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('disables the sign-in button while the request is pending', () => {
  const post = vi.spyOn(axios, 'post').mockReturnValueOnce(new Promise(() => {}))
  render(<App />)

  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  const pendingButton = screen.getByRole('button', { name: 'Signing in…' })
  expect(pendingButton.disabled).toBe(true)
  fireEvent.click(pendingButton)
  expect(post).toHaveBeenCalledTimes(1)
})

test('keeps the sign-in form when the server response has no access token', async () => {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: {} })
  render(<App />)

  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Sign-in is temporarily unavailable. Try again.',
  )
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
})
