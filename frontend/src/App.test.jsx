// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import axios from 'axios'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.jsx'

beforeEach(() => {
  vi.spyOn(axios, 'get').mockResolvedValue({ data: [] })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const credentials = { username: 'alex-guest', password: 'example-password' }

function openSignIn() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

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
  openSignIn()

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
  openSignIn()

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
  openSignIn()

  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  const pendingButton = screen.getByRole('button', { name: 'Signing in…' })
  expect(pendingButton.disabled).toBe(true)
  fireEvent.click(pendingButton)
  expect(post).toHaveBeenCalledTimes(1)
})

test('keeps the sign-in form when the server response has no access token', async () => {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: {} })
  openSignIn()

  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Sign-in is temporarily unavailable. Try again.',
  )
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
})

const events = [
  {
    id: 1,
    event_name: 'Evening Quartet',
    event_venue: 'Lantern Hall',
    event_category: 'concert',
    event_date: '2030-05-18T19:00:00Z',
    event_ticket_price: '120.50',
    event_available_seats: 12,
  },
  {
    id: 2,
    event_name: 'Sunday Art Matinee',
    event_venue: 'Stage House',
    event_category: 'theatre',
    event_date: '2030-05-19T14:00:00Z',
    event_ticket_price: '0.00',
    event_available_seats: 0,
  },
]

function signInForEvents() {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { access: 'sample-access-token' } })
  openSignIn()
  enterCredentials()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

test('loads upcoming events with the access token and shows event details in API order', async () => {
  axios.get.mockResolvedValueOnce({ data: events })
  signInForEvents()

  const list = await screen.findByRole('list', { name: 'Upcoming events' })
  expect(axios.get).toHaveBeenCalledWith('/api/events', expect.objectContaining({
    headers: { Authorization: 'Bearer sample-access-token' },
  }))
  expect([...list.querySelectorAll('h2')].map(title => title.textContent)).toEqual(
    events.map(event => event.event_name),
  )
  expect(screen.getByText('Lantern Hall')).toBeTruthy()
  expect(within(list).getByText('Concert')).toBeTruthy()
  expect(list.querySelector('time').dateTime).toBe(events[0].event_date)
  expect(screen.getByText('120.50')).toBeTruthy()
  expect(screen.getByText('12 seats')).toBeTruthy()
  expect(screen.getByText('Free')).toBeTruthy()
  expect(screen.getByText('Sold out')).toBeTruthy()
})

test('shows a loading message followed by the empty state', async () => {
  let respond
  axios.get.mockReturnValueOnce(new Promise(resolve => { respond = resolve }))
  signInForEvents()

  expect(await screen.findByText('Loading upcoming events…')).toBeTruthy()
  respond({ data: [] })

  expect(await screen.findByText('No upcoming events.')).toBeTruthy()
  expect(screen.queryByText('Loading upcoming events…')).toBeNull()
})

test('shows a retry action when the events request fails', async () => {
  axios.get.mockRejectedValueOnce(new axios.AxiosError('Unavailable'))
    .mockResolvedValueOnce({ data: events })
  signInForEvents()

  expect((await screen.findByRole('alert')).textContent).toBe('Could not load upcoming events.')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await screen.findByRole('heading', { name: 'Evening Quartet' })).toBeTruthy()
  expect(axios.get).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('returns to sign-in when the events endpoint rejects an expired session', async () => {
  axios.get.mockRejectedValueOnce(new axios.AxiosError('Unauthorized', null, null, null, {
    status: 401,
  }))
  signInForEvents()

  expect((await screen.findByRole('alert')).textContent).toBe('Your session expired. Sign in again.')
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
})

test('cancels an in-flight events request when the user signs out', async () => {
  axios.get.mockReturnValueOnce(new Promise(() => {}))
  signInForEvents()

  expect(await screen.findByText('Loading upcoming events…')).toBeTruthy()
  const { signal } = axios.get.mock.calls[0][1]
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

  expect(signal.aborted).toBe(true)
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
})
