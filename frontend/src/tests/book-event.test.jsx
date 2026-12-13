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
  event_code: 'EVT-EXAMPLE',
  event_name: 'Evening Quartet',
  event_venue: 'Lantern Hall',
  event_category: 'concert',
  event_date: '2037-05-18T19:00:00Z',
  event_ticket_price: '25.50',
  event_available_seats: 12,
}
const booking = { id: 42, event: event.id, tickets: 2, total_price: '51.00', booking_status: 'Confirm' }

async function signIn({ isStaff = false, events = [event] } = {}) {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { access: 'sample-access-token', is_staff: isStaff } })
  vi.spyOn(axios, 'get').mockResolvedValue({ data: events })

  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'event-guest' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  await screen.findByRole('heading', { name: 'Upcoming events' })
  return within(await screen.findByRole('article', { name: event.event_name }))
}

function openBooking(card, tickets = '2') {
  fireEvent.click(card.getByRole('button', { name: 'Book', exact: true }))
  fireEvent.change(card.getByLabelText('Tickets'), { target: { value: tickets } })
}

test('books tickets for the signed-in customer and reloads actual availability', async () => {
  const card = await signIn()
  axios.post.mockResolvedValueOnce({ status: 201, data: booking })
  axios.get.mockResolvedValueOnce({ data: [{ ...event, event_available_seats: 9 }] })

  openBooking(card)
  fireEvent.click(card.getByRole('button', { name: 'Confirm booking' }))

  expect(axios.post).toHaveBeenNthCalledWith(2, '/api/events/12/book', { tickets: 2 }, expect.objectContaining({
    headers: { Authorization: 'Bearer sample-access-token' },
  }))
  expect(await screen.findByText('Booked 2 tickets.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'View my bookings' })).toBeTruthy()
  expect(card.queryByText('Booked 2 tickets.')).toBeNull()
  expect(card.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
  expect(await card.findByText('9 seats')).toBeTruthy()
})

test('disables booking for sold-out and started events', async () => {
  const started = { ...event, id: 13, event_name: 'Earlier Show', event_date: '2000-05-18T19:00:00Z' }
  const soldOut = await signIn({ events: [{ ...event, event_available_seats: 0 }, started] })
  const earlierShow = within(screen.getByRole('article', { name: started.event_name }))

  expect(soldOut.getByRole('button', { name: 'Book', exact: true }).disabled).toBe(true)
  expect(earlierShow.getByRole('button', { name: 'Book', exact: true }).disabled).toBe(true)
})

test('checks the quantity and prevents a second submission while booking is pending', async () => {
  const card = await signIn()
  let respond
  axios.post.mockReturnValueOnce(new Promise(resolve => { respond = resolve }))

  openBooking(card, '13')
  fireEvent.click(card.getByRole('button', { name: 'Confirm booking' }))
  expect(axios.post).toHaveBeenCalledTimes(1)
  fireEvent.change(card.getByLabelText('Tickets'), { target: { value: '2' } })
  fireEvent.click(card.getByRole('button', { name: 'Confirm booking' }))

  const pending = card.getByRole('button', { name: 'Booking…' })
  expect(pending.disabled).toBe(true)
  fireEvent.click(pending)
  expect(axios.post).toHaveBeenCalledTimes(2)
  respond({ status: 201, data: booking })
  expect(await screen.findByText('Booked 2 tickets.')).toBeTruthy()
})

test('shows Django’s availability error and keeps the form open', async () => {
  const card = await signIn()
  axios.post.mockRejectedValueOnce(new axios.AxiosError('Invalid booking', null, null, null, {
    status: 400,
    data: { non_field_errors: ['Seats not available.'] },
  }))

  openBooking(card)
  fireEvent.click(card.getByRole('button', { name: 'Confirm booking' }))

  expect((await card.findByRole('alert')).textContent).toBe('Seats not available.')
  expect(card.getByLabelText('Tickets').value).toBe('2')
  expect(screen.queryByText('Booked 2 tickets.')).toBeNull()
})

test('staff cards keep the event management actions', async () => {
  const card = await signIn({ isStaff: true })

  expect(card.getByRole('button', { name: 'Edit' })).toBeTruthy()
  expect(card.queryByRole('button', { name: 'Book', exact: true })).toBeNull()
})

test('keeps a confirmed booking visible when availability fails to refresh', async () => {
  const card = await signIn()
  axios.post.mockResolvedValueOnce({ status: 201, data: booking })
  axios.get.mockRejectedValueOnce(new axios.AxiosError('Unavailable'))
    .mockResolvedValueOnce({ data: [{ ...event, event_available_seats: 9 }] })

  openBooking(card)
  fireEvent.click(card.getByRole('button', { name: 'Confirm booking' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Could not refresh availability.')
  expect(screen.getByText('Booked 2 tickets.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await card.findByText('9 seats')).toBeTruthy()
  expect(axios.post).toHaveBeenCalledTimes(2)
})
