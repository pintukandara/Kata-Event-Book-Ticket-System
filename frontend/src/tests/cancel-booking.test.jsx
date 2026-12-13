// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import axios from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const event = {
  id: 12,
  event_name: 'Evening Quartet',
  event_venue: 'Lantern Hall',
  event_category: 'concert',
  event_date: '2037-05-18T19:00:00Z',
  event_ticket_price: '25.50',
  event_available_seats: 10,
}
const booking = {
  id: 42,
  event: { id: event.id, event_name: event.event_name, event_date: event.event_date },
  tickets: 2,
  total_price: '51.00',
  booking_status: 'Confirm',
  booking_date: '2037-05-17T19:00:00Z',
}

test('keeps events and booking history on separate pages', async () => {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { access: 'sample-access-token' } })
  const get = vi.spyOn(axios, 'get').mockImplementation(async url => ({
    data: url === '/api/bookings/me' ? [booking] : [event],
  }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'event-guest' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  const card = within(await screen.findByRole('article', { name: event.event_name }))
  expect(card.queryByText('51.00')).toBeNull()
  expect(card.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
  expect(get.mock.calls.some(([url]) => url === '/api/bookings/me')).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: /^my bookings$/i }))
  expect(await screen.findByRole('heading', { name: /^my bookings$/i })).toBeTruthy()
  expect(await screen.findByText('51.00')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Back to events' }))
  expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeTruthy()
})
