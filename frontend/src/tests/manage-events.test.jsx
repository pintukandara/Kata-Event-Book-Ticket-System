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
  event_date: '2030-05-18T19:00:00.123456Z',
  event_ticket_price: '25.50',
  event_available_seats: 12,
}
const otherEvent = { ...event, id: 13, event_name: 'Second Show' }
const requestOptions = expect.objectContaining({ headers: { Authorization: 'Bearer sample-access-token' } })

async function signIn(isStaff) {
  vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { access: 'sample-access-token', is_staff: isStaff } })
  vi.spyOn(axios, 'get').mockResolvedValue({ data: [event, otherEvent] })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'event-host' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  const title = await screen.findByRole('heading', { name: event.event_name })
  return within(title.closest('article'))
}

test('regular users see event cards without the admin actions', async () => {
  const card = await signIn(false)

  for (const name of ['Edit', 'Add seats', 'Delete']) {
    expect(card.queryByRole('button', { name, exact: true })).toBeNull()
  }
})

test('edits a prefilled event and keeps its original timestamp when the date is untouched', async () => {
  const edited = { ...event, event_name: 'Late Quartet' }
  const put = vi.spyOn(axios, 'put').mockResolvedValueOnce({ status: 200, data: edited })
  const card = await signIn(true)
  axios.get.mockResolvedValueOnce({ data: [edited, otherEvent] })
  fireEvent.click(card.getByRole('button', { name: 'Edit' }))

  expect(screen.getByRole('heading', { name: 'Edit event' })).toBeTruthy()
  expect(screen.getByLabelText('Event name').value).toBe(event.event_name)
  expect(screen.getByLabelText('Venue').value).toBe(event.event_venue)
  expect(screen.getByLabelText('Category').value).toBe(event.event_category)
  expect(screen.getByLabelText('Available seats').value).toBe('12')
  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: edited.event_name } })
  fireEvent.click(screen.getByRole('button', { name: 'Save event' }))

  expect(put).toHaveBeenCalledWith('/api/events/12', {
    event_name: edited.event_name,
    event_venue: event.event_venue,
    event_category: event.event_category,
    event_date: event.event_date,
    event_ticket_price: event.event_ticket_price,
    event_available_seats: event.event_available_seats,
  }, requestOptions)
  expect(await screen.findByRole('heading', { name: edited.event_name })).toBeTruthy()
  expect(screen.getByText('Event updated.')).toBeTruthy()
})

test('adds a positive increment and displays the availability returned by Django', async () => {
  const card = await signIn(true)
  axios.post.mockResolvedValueOnce({ status: 200, data: { ...event, event_available_seats: 16 } })
  fireEvent.click(card.getByRole('button', { name: 'Add seats' }))

  fireEvent.change(card.getByLabelText('Seats to add'), { target: { value: '0' } })
  fireEvent.click(card.getByRole('button', { name: 'Save seats' }))
  expect(axios.post).toHaveBeenCalledTimes(1)
  fireEvent.change(card.getByLabelText('Seats to add'), { target: { value: '3' } })
  fireEvent.click(card.getByRole('button', { name: 'Save seats' }))

  expect(axios.post).toHaveBeenNthCalledWith(2, '/api/events/12/add-seats', { seats: 3 }, requestOptions)
  expect(await card.findByText('16 seats')).toBeTruthy()
  expect(card.getByText('Seats added.')).toBeTruthy()
})

test('shows Django’s seat-limit error without changing the available seats', async () => {
  const card = await signIn(true)
  axios.post.mockRejectedValueOnce(new axios.AxiosError('Invalid seats', null, null, null, {
    status: 400,
    data: { seats: 'The resulting seat count exceeds the database limit.' },
  }))
  fireEvent.click(card.getByRole('button', { name: 'Add seats' }))
  fireEvent.change(card.getByLabelText('Seats to add'), { target: { value: '3' } })
  fireEvent.click(card.getByRole('button', { name: 'Save seats' }))

  expect((await card.findByRole('alert')).textContent).toBe('The resulting seat count exceeds the database limit.')
  expect(card.getByText('12 seats')).toBeTruthy()
})

test('requires confirmation before deleting and removes only the selected card', async () => {
  const remove = vi.spyOn(axios, 'delete').mockResolvedValueOnce({ status: 204 })
  const card = await signIn(true)
  fireEvent.click(card.getByRole('button', { name: 'Delete' }))
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(card.getByRole('button', { name: 'Cancel' }))
  expect(remove).not.toHaveBeenCalled()

  fireEvent.click(card.getByRole('button', { name: 'Delete' }))
  fireEvent.click(card.getByRole('button', { name: 'Confirm delete' }))

  expect(remove).toHaveBeenCalledWith('/api/events/12', requestOptions)
  expect(await screen.findByText('Event deleted.')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: event.event_name })).toBeNull()
  expect(screen.getByRole('heading', { name: otherEvent.event_name })).toBeTruthy()
})
