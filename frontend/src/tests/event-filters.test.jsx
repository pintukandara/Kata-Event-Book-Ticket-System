// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import axios from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import * as eventApi from '../api/eventApi.js'
import EventFilters from '../components/EventFilters.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function enter(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function search() {
  fireEvent.click(screen.getByRole('button', { name: 'Search events' }))
}

test('applies populated filters using the Django parameter names and preserves zero prices', () => {
  const onApply = vi.fn()
  render(<EventFilters onApply={onApply} onClear={vi.fn()} />)

  fireEvent.click(screen.getByText('More filters'))
  enter('Event name', '  Jazz  ')
  enter('Venue', '  Central Hall ')
  enter('Category', 'concert')
  enter('Minimum price', '0.00')
  enter('Maximum price', '50.50')
  enter('Start date', '2030-05-10')
  enter('End date', '2030-05-12')
  search()

  expect(onApply).toHaveBeenCalledExactlyOnceWith({
    name: 'Jazz', venue: 'Central Hall', category: 'concert',
    min_price: '0.00', max_price: '50.50', start_date: '2030-05-10', end_date: '2030-05-12',
  })
})

test('omits blank fields and resets the form when clearing filters', () => {
  const onApply = vi.fn()
  const onClear = vi.fn()
  render(<EventFilters onApply={onApply} onClear={onClear} />)

  enter('Event name', '  ')
  fireEvent.click(screen.getByText('More filters'))
  enter('Venue', 'West Hall')
  search()
  expect(onApply).toHaveBeenCalledExactlyOnceWith({ venue: 'West Hall' })

  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(onClear).toHaveBeenCalledOnce()
  expect(screen.getByLabelText('Event name').value).toBe('')
  expect(screen.getByLabelText('Venue').value).toBe('')
})

test('reports reversed price and date ranges without running a search', () => {
  const onApply = vi.fn()
  render(<EventFilters onApply={onApply} onClear={vi.fn()} />)

  fireEvent.click(screen.getByText('More filters'))
  enter('Minimum price', '20')
  enter('Maximum price', '10')
  search()
  expect(screen.getByRole('alert').textContent).toMatch(/maximum price/i)
  expect(onApply).not.toHaveBeenCalled()

  enter('Maximum price', '20')
  enter('Start date', '2030-05-12')
  enter('End date', '2030-05-10')
  search()
  expect(screen.getByRole('alert').textContent).toMatch(/end date/i)
  expect(onApply).not.toHaveBeenCalled()

  enter('End date', '2030-05-12')
  search()
  expect(onApply).toHaveBeenCalledOnce()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('sends authenticated list and search requests to their respective routes', async () => {
  const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: [] })
  const signal = new AbortController().signal
  const filters = { venue: 'West Hall', max_price: '0' }

  expect(typeof eventApi.listEvents).toBe('function')
  await eventApi.listEvents('access-token', signal)
  await eventApi.listEvents('access-token', signal, filters)

  expect(get).toHaveBeenNthCalledWith(1, '/api/events', expect.objectContaining({
    headers: { Authorization: 'Bearer access-token' }, signal,
  }))
  expect(get).toHaveBeenNthCalledWith(2, '/api/events/search', expect.objectContaining({
    headers: { Authorization: 'Bearer access-token' }, signal, params: filters,
  }))
})
