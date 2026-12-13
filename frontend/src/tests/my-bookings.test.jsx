// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import axios from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import MyBookings from '../pages/MyBookings.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const booking = {
  id: 42,
  event: { id: 12, event_name: 'Evening Quartet', event_date: '2037-05-18T19:00:00Z' },
  tickets: 2,
  total_price: '51.00',
  booking_date: '2026-12-13T12:00:00Z',
  booking_status: 'Confirm',
}
const nextBooking = { ...booking, id: 43, event: { ...booking.event, event_name: 'Afternoon Quartet' } }
const authorization = expect.objectContaining({ headers: { Authorization: 'Bearer sample-access-token' } })

function renderPage() {
  const onBack = vi.fn()
  const onSessionExpired = vi.fn()
  render(<MyBookings accessToken="sample-access-token" onBack={onBack} onSessionExpired={onSessionExpired} />)
  return { onBack, onSessionExpired }
}

test('shows the signed-in user’s reservations, including deleted and past events', async () => {
  const pastBooking = { ...nextBooking, event: { ...nextBooking.event, event_date: '2000-05-18T19:00:00Z' } }
  const deletedBooking = { ...nextBooking, id: 44, event: null, booking_status: 'Cancelled' }
  const get = vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: [booking, pastBooking, deletedBooking] })
  renderPage()

  const active = within(await screen.findByRole('article', { name: 'Evening Quartet' }))
  const past = within(screen.getByRole('article', { name: 'Afternoon Quartet' }))
  const deleted = within(screen.getByRole('article', { name: 'Event deleted' }))
  expect(get).toHaveBeenCalledWith('/api/bookings/me', authorization)
  expect(active.getByText('Booking #42')).toBeTruthy()
  expect(active.getByText('2 tickets')).toBeTruthy()
  expect(active.getByText('51.00')).toBeTruthy()
  expect(active.getByText('Confirmed')).toBeTruthy()
  expect(active.getByRole('button', { name: 'Cancel booking' })).toBeTruthy()
  expect(past.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
  expect(deleted.getByText('Cancelled')).toBeTruthy()
  expect(deleted.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
})

test('cancels the selected booking after confirmation and leaves other bookings confirmed', async () => {
  const get = vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: [booking, nextBooking] })
  const post = vi.spyOn(axios, 'post').mockResolvedValueOnce({ status: 200, data: { ...booking, booking_status: 'Cancelled' } })
  renderPage()

  const selected = within(await screen.findByRole('article', { name: 'Evening Quartet' }))
  fireEvent.click(selected.getByRole('button', { name: 'Cancel booking' }))
  fireEvent.click(selected.getByRole('button', { name: 'Keep booking' }))
  expect(post).not.toHaveBeenCalled()
  fireEvent.click(selected.getByRole('button', { name: 'Cancel booking' }))
  fireEvent.click(selected.getByRole('button', { name: 'Confirm cancellation' }))

  expect(post).toHaveBeenCalledWith('/api/bookings/42/cancel', null, authorization)
  expect(await selected.findByText('Cancelled')).toBeTruthy()
  expect(selected.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
  expect(within(screen.getByRole('article', { name: 'Afternoon Quartet' })).getByText('Confirmed')).toBeTruthy()
  expect(get).toHaveBeenCalledTimes(1)
})

test('offers a retry on load failure and shows an empty state on success', async () => {
  vi.spyOn(axios, 'get').mockRejectedValueOnce(new axios.AxiosError('Offline')).mockResolvedValueOnce({ data: [] })
  const { onBack } = renderPage()

  expect(screen.getByText('Loading bookings…')).toBeTruthy()
  expect((await screen.findByRole('alert')).textContent).toBe('Could not load your bookings.')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('You have no bookings yet.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Back to events' }))
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('keeps the booking confirmed and displays Django’s cancellation error', async () => {
  vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: [booking] })
  vi.spyOn(axios, 'post').mockRejectedValueOnce(new axios.AxiosError('Rejected', null, null, null, {
    status: 400,
    data: { detail: 'This event has already started or been deleted.' },
  }))
  renderPage()

  const selected = within(await screen.findByRole('article', { name: 'Evening Quartet' }))
  fireEvent.click(selected.getByRole('button', { name: 'Cancel booking' }))
  fireEvent.click(selected.getByRole('button', { name: 'Confirm cancellation' }))
  expect((await selected.findByRole('alert')).textContent).toBe('This event has already started or been deleted.')
  expect(selected.getByText('Confirmed')).toBeTruthy()
})

test('returns to authentication if the booking request finds an expired session', async () => {
  vi.spyOn(axios, 'get').mockRejectedValueOnce(new axios.AxiosError('Unauthorized', null, null, null, { status: 401 }))
  const { onSessionExpired } = renderPage()

  await vi.waitFor(() => expect(onSessionExpired).toHaveBeenCalledTimes(1))
})
