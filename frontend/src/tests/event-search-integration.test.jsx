// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
const earlierEvent = { ...event, id: 13, event_name: 'Earlier Quartet', event_date: '2000-05-18T19:00:00Z' }

test('searches Django and clears back to the upcoming events list', async () => {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { access: 'sample-access-token' } })
  const get = vi.spyOn(axios, 'get').mockImplementation(async url => ({
    data: url === '/api/events/search' ? [earlierEvent] : [event],
  }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'event-guest' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await screen.findByRole('heading', { name: event.event_name })

  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: 'Earlier' } })
  fireEvent.click(screen.getByRole('button', { name: 'Search events' }))

  expect(await screen.findByRole('heading', { name: 'Search results' })).toBeTruthy()
  expect(await screen.findByRole('heading', { name: earlierEvent.event_name })).toBeTruthy()
  expect(get).toHaveBeenCalledWith('/api/events/search', expect.objectContaining({
    headers: { Authorization: 'Bearer sample-access-token' },
    params: { name: 'Earlier' },
  }))
  expect(screen.getByRole('button', { name: 'Book', exact: true }).disabled).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(await screen.findByRole('heading', { name: event.event_name })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Upcoming events' })).toBeTruthy()
})
