// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import axios from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const localStart = '2030-05-18T19:00'
const eventData = {
  event_name: 'Evening Quartet',
  event_venue: 'Lantern Hall',
  event_category: 'concert',
  event_date: new Date(localStart).toISOString(),
  event_ticket_price: '25.50',
  event_available_seats: 12,
}

function signIn(isStaff) {
  const post = vi.spyOn(axios, 'post').mockResolvedValueOnce({
    data: { access: 'sample-access-token', is_staff: isStaff },
  })
  vi.spyOn(axios, 'get').mockResolvedValue({ data: [] })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'event-host' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  return post
}

async function openCreateEvent() {
  fireEvent.click(await screen.findByRole('button', { name: 'Create event' }))
}

function fillEvent() {
  for (const [label, value] of [
    ['Event name', eventData.event_name],
    ['Venue', eventData.event_venue],
    ['Category', eventData.event_category],
    ['Start date and time', localStart],
    ['Ticket price', eventData.event_ticket_price],
    ['Available seats', `${eventData.event_available_seats}`],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
}

test('regular users do not see the create-event action', async () => {
  signIn(false)

  expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Create event' })).toBeNull()
})

test('a staff member creates an event and sees it in the refreshed list', async () => {
  const saved = { ...eventData, id: 12, event_code: 'EVT-EXAMPLE' }
  const post = signIn(true).mockResolvedValueOnce({ status: 201, data: saved })
  axios.get.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [saved] })

  await openCreateEvent()
  expect(screen.getByRole('heading', { name: 'Create event' })).toBeTruthy()
  fillEvent()
  fireEvent.click(screen.getByRole('button', { name: 'Save event' }))

  expect(post).toHaveBeenNthCalledWith(2, '/api/events', eventData, expect.objectContaining({
    headers: { Authorization: 'Bearer sample-access-token' },
  }))
  expect(await screen.findByRole('heading', { name: 'Evening Quartet' })).toBeTruthy()
  expect(screen.getByText('Event created.')).toBeTruthy()
})

test('shows the server validation error and keeps the event form open', async () => {
  signIn(true).mockRejectedValueOnce(new axios.AxiosError('Invalid event', null, null, null, {
    status: 400,
    data: { event_date: ['Event date must be in the future.'] },
  }))

  await openCreateEvent()
  fillEvent()
  fireEvent.click(screen.getByRole('button', { name: 'Save event' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Event date must be in the future.')
  expect(screen.getByLabelText('Start date and time').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByLabelText('Event name').value).toBe(eventData.event_name)
})

test('reports when Django denies event creation after staff access is removed', async () => {
  signIn(true).mockRejectedValueOnce(new axios.AxiosError('Forbidden', null, null, null, {
    status: 403,
  }))

  await openCreateEvent()
  fillEvent()
  fireEvent.click(screen.getByRole('button', { name: 'Save event' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Only admins can create events.')
  expect(screen.getByRole('heading', { name: 'Create event' })).toBeTruthy()
})
