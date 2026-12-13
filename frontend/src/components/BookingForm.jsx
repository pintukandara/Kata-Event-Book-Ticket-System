import axios from 'axios'
import { useEffect, useRef, useState } from 'react'
import { bookEvent } from '../api/bookingApi.js'

const bookingUnavailable = 'Could not confirm the booking. Check availability before trying again.'

function BookingForm({ event, accessToken, onBooked, onSessionExpired }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [clock, setClock] = useState(Date.now)
  const pending = useRef(null)
  const startsAt = Date.parse(event.event_date)
  const seats = event.event_available_seats
  const canBook = startsAt > clock && seats > 0
  const ticketsId = `booking-tickets-${event.id}`

  useEffect(() => {
    let timer
    function checkStartTime() {
      const now = Date.now()
      const remaining = startsAt - now
      if (remaining <= 0) setClock(now)
      else timer = setTimeout(checkStartTime, Math.min(remaining, 2_147_483_647))
    }
    if (Number.isFinite(startsAt)) timer = setTimeout(checkStartTime, 0)
    return () => clearTimeout(timer)
  }, [startsAt])

  useEffect(() => () => pending.current?.abort(), [])

  function openBooking() {
    const now = Date.now()
    setClock(now)
    if (startsAt > now && seats > 0) {
      setError('')
      setOpen(true)
    }
  }

  async function handleSubmit(formEvent) {
    formEvent.preventDefault()
    if (pending.current) return

    const now = Date.now()
    setClock(now)
    setError('')
    if (!(startsAt > now) || seats < 1) {
      setError('This event is no longer available to book.')
      return
    }
    const tickets = Number(new FormData(formEvent.currentTarget).get('tickets'))
    if (!Number.isSafeInteger(tickets) || tickets < 1 || tickets > seats) {
      setError(`Enter a whole number from 1 to ${seats}.`)
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setIsSubmitting(true)
    try {
      const { status, data } = await bookEvent(event.id, tickets, accessToken, controller.signal)
      if (controller.signal.aborted) return
      if (status === 201) {
        setOpen(false)
        onBooked({
          eventId: event.id,
          tickets: data?.tickets ?? tickets,
        })
      } else {
        setError(bookingUnavailable)
      }
    } catch (requestError) {
      if (controller.signal.aborted) return
      const response = axios.isAxiosError(requestError) ? requestError.response : undefined
      if (response?.status === 401) {
        onSessionExpired()
        return
      }
      if (response?.status === 400) {
        const errors = response.data?.non_field_errors ?? response.data?.tickets
        const message = Array.isArray(errors) ? errors[0] : errors
        setError(typeof message === 'string' ? message : 'Check the ticket quantity and try again.')
      } else if (response?.status === 404) {
        setError('This event is no longer available to book.')
      } else {
        setError(bookingUnavailable)
      }
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setIsSubmitting(false)
    }
  }

  if (!open) {
    return <button className="account-button" disabled={!canBook} onClick={openBooking} type="button">Book</button>
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit} aria-busy={isSubmitting}>
      <div>
        <label className="mb-1.5 block font-medium" htmlFor={ticketsId}>Tickets</label>
        <input
          className="account-input"
          defaultValue="1"
          disabled={!canBook || isSubmitting}
          id={ticketsId}
          max={seats}
          min="1"
          name="tickets"
          required
          step="1"
          type="number"
        />
      </div>
      {error && <p role="alert" className="text-error">{error}</p>}
      {!canBook && !error && !isSubmitting && <p>This event is no longer available to book.</p>}
      <div className="flex flex-wrap gap-2">
        <button className="account-button" disabled={!canBook || isSubmitting} type="submit">
          {isSubmitting ? 'Booking…' : 'Confirm booking'}
        </button>
        <button className="account-button account-button-secondary" disabled={isSubmitting} onClick={() => setOpen(false)} type="button">
          Cancel
        </button>
      </div>
    </form>
  )
}

export default BookingForm
