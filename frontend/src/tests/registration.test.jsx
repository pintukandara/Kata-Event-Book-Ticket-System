// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import axios from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const registration = {
  username: 'new-guest',
  email: 'new-guest@example.test',
  password: 'registration-test-password',
}

function openRegistration() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

function fillRegistration() {
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: registration.username } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: registration.email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: registration.password } })
}

function submitRegistration() {
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

test('opens on a landing page with sign-in and registration actions', () => {
  render(<App />)

  expect(screen.getByRole('heading', { name: 'Event Ticketing System' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy()
  expect(screen.queryByLabelText('Password')).toBeNull()
})

test('registers a new user and lets them sign in to the dashboard', async () => {
  const post = vi.spyOn(axios, 'post')
    .mockResolvedValueOnce({ status: 201, data: { username: registration.username, email: registration.email } })
    .mockResolvedValueOnce({ data: { access: 'sample-access-token' } })
  vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: [] })

  openRegistration()
  fillRegistration()
  submitRegistration()

  expect(post).toHaveBeenNthCalledWith(1, '/api/auth/register', registration, expect.any(Object))
  expect((await screen.findByRole('status')).textContent).toBe('Account created. Sign in to view upcoming events.')
  expect(screen.getByLabelText('Username').value).toBe(registration.username)
  expect(screen.getByLabelText('Password').value).toBe('')

  fireEvent.change(screen.getByLabelText('Password'), { target: { value: registration.password } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(post).toHaveBeenNthCalledWith(2, '/api/auth/login', {
    username: registration.username,
    password: registration.password,
  }, expect.any(Object))
  expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeTruthy()
})

test('shows a duplicate-email error and lets the user correct it', async () => {
  const post = vi.spyOn(axios, 'post')
    .mockRejectedValueOnce(new axios.AxiosError('Bad request', null, null, null, {
      status: 400,
      data: { email: ['Email ID Already exists'] },
    }))
    .mockResolvedValueOnce({ status: 201 })

  openRegistration()
  fillRegistration()
  submitRegistration()

  expect((await screen.findByRole('alert')).textContent).toContain('Email ID Already exists')
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true')

  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'replacement@example.test' } })
  submitRegistration()

  expect(post).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()
})

test('prevents a second request while signup is pending and shows a service error', async () => {
  let rejectRequest
  const post = vi.spyOn(axios, 'post').mockReturnValueOnce(new Promise((_, reject) => {
    rejectRequest = reject
  }))

  openRegistration()
  fillRegistration()
  submitRegistration()

  const pending = screen.getByRole('button', { name: 'Creating account…' })
  expect(pending.disabled).toBe(true)
  fireEvent.click(pending)
  expect(post).toHaveBeenCalledTimes(1)

  rejectRequest(new axios.AxiosError('Server unavailable'))

  expect((await screen.findByRole('alert')).textContent).toBe('Could not create the account. Try again.')
  expect(screen.getByRole('button', { name: 'Create account' }).disabled).toBe(false)
})
