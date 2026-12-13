import axios from 'axios'
import { useEffect, useRef, useState } from 'react'
import { cancelBooking, getMyBookings } from '../api/bookingApi.js'

const eventDateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})
const cancellationFallback = 'Could not confirm the cancellation. Try again or reload your bookings.'

function BookingCard({ booking, accessToken, now, onCancelled, onSessionExpired }) {
  const [confirming, setConfirming] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(null)
  const titleId = `booking-title-${booking.id}`
  const startsAt = Date.parse(booking.event?.event_date)
  const cancelled = booking.booking_status === 'Cancelled'
  const canCancel = !cancelled && startsAt > now && booking.booking_status === 'Confirm'
  const tickets = `${booking.tickets} ${booking.tickets === 1 ? 'ticket' : 'tickets'}`

  useEffect(() => () => pending.current?.abort(), [])

  async function confirmCancellation() {
    if (pending.current) return
    if (!canCancel || startsAt <= Date.now()) {
      setError('This event has already started.')
      return
    }

    setError('')
    const controller = new AbortController()
    pending.current = controller
    setIsCancelling(true)

    try {
      const { status, data } = await cancelBooking(booking.id, accessToken, controller.signal)
      if (controller.signal.aborted) return
      if (status !== 200 || data?.id !== booking.id || data.booking_status !== 'Cancelled') {
        setError(cancellationFallback)
        return
      }
      setConfirming(false)
      onCancelled(data)
    } catch (requestError) {
      if (controller.signal.aborted) return
      const response = axios.isAxiosError(requestError) ? requestError.response : undefined
      if (response?.status === 401) {
        onSessionExpired()
        return
      }
      const detail = response?.data?.detail
      if (response?.status === 400 && typeof detail === 'string') setError(detail)
      else if (response?.status === 404) setError('This booking is no longer available.')
      else setError(cancellationFallback)
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setIsCancelling(false)
    }
  }

  return (
    <article aria-labelledby={titleId} className="flex h-full min-w-0 flex-col gap-4 rounded-2xl border border-panel/15 bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink/70">Booking #{booking.id}</p>
        <p className={`rounded-full px-2.5 py-1 text-sm font-medium ${cancelled ? 'bg-page text-ink/75' : 'bg-action/10 text-action'}`} aria-live="polite">
          {cancelled ? 'Cancelled' : 'Confirmed'}
        </p>
      </div>
      <div>
        <h2 id={titleId} className="font-display text-2xl wrap-anywhere">{booking.event?.event_name ?? 'Event deleted'}</h2>
        {Number.isFinite(startsAt) && (
          <p className="mt-1 text-sm text-ink/80">
            <time dateTime={booking.event.event_date}>{eventDateTime.format(startsAt)}</time>
          </p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-panel/15 pt-3 text-sm">
        <div>
          <dt className="text-ink/75">Quantity</dt>
          <dd className="font-semibold tabular-nums">{tickets}</dd>
        </div>
        <div>
          <dt className="text-ink/75">Total price</dt>
          <dd className="font-semibold tabular-nums">{booking.total_price}</dd>
        </div>
      </dl>
      {canCancel && (confirming ? (
        <div className="space-y-2">
          <p>Cancel this booking for {tickets}?</p>
          <div className="flex flex-wrap gap-2">
            <button className="account-button" disabled={isCancelling} onClick={confirmCancellation} type="button">
              {isCancelling ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
            <button
              className="account-button account-button-secondary"
              disabled={isCancelling}
              onClick={() => { setConfirming(false); setError('') }}
              type="button"
            >
              Keep booking
            </button>
          </div>
        </div>
      ) : (
        <button className="account-link self-start text-error" onClick={() => setConfirming(true)} type="button">Cancel booking</button>
      ))}
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
    </article>
  )
}

export default function MyBookings({ accessToken, onBack, onSessionExpired }) {
  const [result, setResult] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function loadBookings() {
      try {
        const { data } = await getMyBookings(accessToken, signal)
        if (signal.aborted) return
        setResult(Array.isArray(data) ? { status: 'ready', bookings: data } : { status: 'error' })
        setNow(Date.now())
      } catch (error) {
        if (signal.aborted) return
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          onSessionExpired()
          return
        }
        setResult({ status: 'error' })
      }
    }

    loadBookings()
    return () => controller.abort()
  }, [accessToken, attempt, onSessionExpired])

  useEffect(() => {
    if (result.status !== 'ready') return
    const nextStart = result.bookings.reduce((earliest, booking) => {
      const start = Date.parse(booking.event?.event_date)
      return start > now && booking.booking_status === 'Confirm' ? Math.min(earliest, start) : earliest
    }, Infinity)
    if (!Number.isFinite(nextStart)) return
    const timer = setTimeout(() => setNow(Date.now()), Math.min(nextStart - Date.now(), 2_147_483_647))
    return () => clearTimeout(timer)
  }, [result, now])

  function updateBooking(updated) {
    setResult(current => ({
      ...current,
      bookings: current.bookings.map(booking => booking.id === updated.id ? updated : booking),
    }))
  }

  function retry() {
    setResult({ status: 'loading' })
    setAttempt(count => count + 1)
  }

  return (
    <main className="min-h-dvh bg-page px-5 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <button className="account-link" onClick={onBack} type="button">Back to events</button>
        <h1 className="mt-4 font-display text-4xl tracking-tight sm:text-5xl">My Bookings</h1>
        {result.status === 'loading' && <p className="mt-6" role="status">Loading bookings…</p>}
        {result.status === 'error' && (
          <div className="mt-6 rounded-lg border border-error/25 bg-paper p-4">
            <p role="alert" className="text-error">Could not load your bookings.</p>
            <button className="account-link mt-2" onClick={retry} type="button">Retry</button>
          </div>
        )}
        {result.status === 'ready' && (result.bookings.length === 0 ? (
          <p className="mt-6">You have no bookings yet.</p>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2" aria-label="Your bookings" role="list">
            {result.bookings.map(booking => (
              <li key={booking.id}>
                <BookingCard
                  accessToken={accessToken}
                  booking={booking}
                  now={now}
                  onCancelled={updateBooking}
                  onSessionExpired={onSessionExpired}
                />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </main>
  )
}
