import axios from 'axios'
import { useEffect, useRef, useState } from 'react'
import { addEventSeats, deleteEvent } from '../api/eventApi.js'
import BookingForm from './BookingForm.jsx'

const eventTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})

function EventCard({ event, accessToken, onEdit, onSeatsAdded, onDeleted, onBooked, onSessionExpired }) {
  const [action, setAction] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const pending = useRef(null)
  const addingSeats = action === 'seats'
  const seats = event.event_available_seats
  const seatLabel = seats === 1 ? '1 seat' : `${seats} seats`
  const headingId = `event-title-${event.id}`
  const seatsId = `seats-to-add-${event.id}`

  useEffect(() => () => pending.current?.abort(), [])

  function openAction(nextAction) {
    setError('')
    setNotice('')
    setAction(nextAction)
  }

  async function handleSubmit(formEvent) {
    formEvent.preventDefault()
    if (pending.current) return

    setError('')
    const count = Number(new FormData(formEvent.currentTarget).get('seats'))
    if (addingSeats && (!Number.isSafeInteger(count) || count < 1)) {
      setError('Enter a positive whole number of seats.')
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    pending.current = controller
    setIsSubmitting(true)
    const failureMessage = addingSeats ? 'Could not add seats. Try again.' : 'Could not delete the event. Try again.'

    try {
      if (addingSeats) {
        const { status, data } = await addEventSeats(event.id, count, accessToken, signal)
        if (signal.aborted) return
        if (status === 200 && data?.id === event.id) {
          onSeatsAdded(data)
          setAction(null)
          setNotice('Seats added.')
        } else {
          setError(failureMessage)
        }
      } else {
        const { status } = await deleteEvent(event.id, accessToken, signal)
        if (signal.aborted) return
        if (status === 204) onDeleted(event.id)
        else setError(failureMessage)
      }
    } catch (requestError) {
      if (signal.aborted) return
      const response = axios.isAxiosError(requestError) ? requestError.response : undefined
      if (response?.status === 401) {
        onSessionExpired()
        return
      }
      const seatErrors = response?.status === 400 ? response.data?.seats : undefined
      const seatMessage = Array.isArray(seatErrors) ? seatErrors[0] : seatErrors
      if (response?.status === 403) setError('Only admins can manage events.')
      else if (addingSeats && typeof seatMessage === 'string') setError(seatMessage)
      else setError(failureMessage)
    } finally {
      pending.current = null
      if (!signal.aborted) setIsSubmitting(false)
    }
  }

  return (
    <li className="min-w-0">
      <article aria-labelledby={headingId} className="flex h-full flex-col overflow-hidden rounded-2xl border border-panel/15 bg-paper">
        <div className="grow px-5 pt-6 pb-5 sm:px-6">
          <p className="text-sm font-semibold text-action">
            {event.event_category.charAt(0).toUpperCase() + event.event_category.slice(1)}
          </p>
          <h2 id={headingId} className="mt-3 font-display text-3xl leading-tight wrap-anywhere">{event.event_name}</h2>
          <p className="mt-2 text-base wrap-anywhere text-ink/85">{event.event_venue}</p>
          <time className="mt-3 block text-sm text-ink/80" dateTime={event.event_date}>
            {eventTime.format(new Date(event.event_date))}
          </time>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-dashed border-panel/30 bg-page/40 px-5 py-4 text-sm sm:px-6">
          <div>
            <dt className="text-ink/75">Ticket price</dt>
            <dd className="mt-1 font-semibold tabular-nums">
              {Number(event.event_ticket_price) === 0 ? 'Free' : event.event_ticket_price}
            </dd>
          </div>
          <div>
            <dt className="text-ink/75">Availability</dt>
            <dd className="mt-1 font-semibold tabular-nums">{seats === 0 ? 'Sold out' : seatLabel}</dd>
          </div>
        </dl>
        {onEdit ? (
          <div className="border-t border-panel/15 px-5 py-4 text-sm sm:px-6">
            {action ? (
              <form className="space-y-3" onSubmit={handleSubmit} aria-busy={isSubmitting}>
                {addingSeats ? (
                  <div>
                    <label className="mb-1.5 block font-medium" htmlFor={seatsId}>Seats to add</label>
                    <input className="account-input" id={seatsId} min="1" name="seats" required step="1" type="number" />
                  </div>
                ) : <p>Delete {event.event_name}?</p>}
                {error && <p role="alert" className="text-error">{error}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <button className="account-button" disabled={isSubmitting} type="submit">
                    {isSubmitting ? 'Saving…' : addingSeats ? 'Save seats' : 'Confirm delete'}
                  </button>
                  <button className="account-button account-button-secondary" disabled={isSubmitting} onClick={() => openAction(null)} type="button">
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button className="account-button account-button-secondary" onClick={onEdit} type="button">Edit</button>
                <button className="account-button account-button-secondary" onClick={() => openAction('seats')} type="button">Add seats</button>
                <button
                  className="min-h-11 rounded-md border border-error/60 px-3 font-semibold text-error hover:bg-error/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
                  onClick={() => openAction('delete')}
                  type="button"
                >
                  Delete
                </button>
              </div>
            )}
            {notice && <p aria-live="polite" className="mt-3">{notice}</p>}
          </div>
        ) : (
          <div className="border-t border-panel/15 px-5 py-4 text-sm sm:px-6">
            <BookingForm
              accessToken={accessToken}
              event={event}
              onBooked={onBooked}
              onSessionExpired={onSessionExpired}
            />
          </div>
        )}
      </article>
    </li>
  )
}

export default EventCard
