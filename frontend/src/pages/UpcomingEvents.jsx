import axios from 'axios'
import { useEffect, useState } from 'react'
import { listEvents } from '../api/eventApi.js'
import EventCard from '../components/EventCard.jsx'
import EventFilters from '../components/EventFilters.jsx'

function UpcomingEvents({ session, eventNotice, onCreateEvent, onEditEvent, onEventDeleted, onSignOut, onViewBookings, onSessionExpired }) {
  const { accessToken, username } = session
  const [result, setResult] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState({})
  const [booking, setBooking] = useState(null)
  const searching = Object.keys(filters).length > 0

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    function reportLoadError() {
      setResult(current => current.status === 'ready'
        ? { ...current, refreshFailed: true }
        : { status: 'error' })
    }

    async function loadEvents() {
      try {
        const { data } = await listEvents(accessToken, signal, filters)
        if (signal.aborted) return
        if (!Array.isArray(data)) {
          reportLoadError()
          return
        }
        setResult({ status: 'ready', events: data })
      } catch (error) {
        if (signal.aborted) return
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          onSessionExpired()
          return
        }
        reportLoadError()
      }
    }

    loadEvents()
    return () => controller.abort()
  }, [accessToken, attempt, filters, onSessionExpired])

  function handleSeatsAdded(updatedEvent) {
    setResult(current => current.status === 'ready' ? {
      ...current,
      events: current.events.map(event => event.id === updatedEvent.id ? updatedEvent : event),
    } : current)
  }

  function handleDeleted(id) {
    setResult(current => current.status === 'ready' ? {
      ...current,
      events: current.events.filter(event => event.id !== id),
    } : current)
    onEventDeleted()
  }

  function refreshEvents() {
    setAttempt(count => count + 1)
  }

  function handleBooked(confirmedBooking) {
    setBooking(confirmedBooking)
    setResult(current => current.status === 'ready' ? {
      ...current,
      events: current.events.map(event => event.id === confirmedBooking.eventId ? {
        ...event,
        event_available_seats: Math.max(0, event.event_available_seats - confirmedBooking.tickets),
      } : event),
    } : current)
    refreshEvents()
  }

  function retry() {
    setResult({ status: 'loading' })
    refreshEvents()
  }

  function applyFilters(nextFilters) {
    setResult({ status: 'loading' })
    setFilters(nextFilters)
  }

  const heading = searching ? 'Search results' : 'Upcoming events'
  const headerButton = 'shrink-0 rounded-lg border border-white/45 px-3 py-2 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white'

  return (
    <div className="min-h-dvh bg-page text-ink">
      <header className="bg-panel text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <p className="font-display text-2xl tracking-tight sm:text-3xl">Event Ticketing System</p>
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
            <p role="status" className="min-w-0 text-sm wrap-anywhere text-white/85">Signed in as {username}.</p>
            <button className={headerButton} onClick={onViewBookings} type="button">My Bookings</button>
            <button className={headerButton} onClick={onSignOut} type="button">Sign out</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 id="events-heading" className="font-display text-4xl leading-tight tracking-tight sm:text-6xl">
            {heading}
          </h1>
          {onCreateEvent && (
            <button className="account-button" onClick={onCreateEvent} type="button">Create event</button>
          )}
        </div>
        {eventNotice && <p aria-live="polite" className="mt-4 text-ink">{eventNotice}</p>}
        {booking && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-panel/15 bg-paper p-4">
            <p aria-live="polite" className="font-medium">
              Booked {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}.
            </p>
            <button className="account-link" onClick={onViewBookings} type="button">View my bookings</button>
          </div>
        )}
        <div className="mt-6 sm:mt-8">
          <EventFilters onApply={applyFilters} onClear={() => applyFilters({})} />
        </div>
        <div className="mt-5 sm:mt-6">
          <div aria-live="polite" className="text-ink/85">
            {result.status === 'loading' && (searching ? 'Searching events…' : 'Loading upcoming events…')}
            {result.status === 'ready' && result.events.length === 0 && (
              searching ? 'No events match your filters.' : 'No upcoming events.'
            )}
            {result.status === 'ready' && searching && result.events.length > 0 && (
              <p className="mb-4 text-sm">{result.events.length} {result.events.length === 1 ? 'event' : 'events'} found.</p>
            )}
          </div>
          {result.status === 'ready' && result.refreshFailed && (
            <div className="mb-4 rounded-lg border border-error/25 bg-paper p-4">
              <p role="alert" className="text-error">Could not refresh availability.</p>
              <button className="account-link mt-2" onClick={refreshEvents} type="button">Retry</button>
            </div>
          )}
          {result.status === 'error' && (
            <div className="rounded-xl border border-error/25 bg-paper p-5">
              <p role="alert" className="text-error">
                {searching ? 'Could not load search results.' : 'Could not load upcoming events.'}
              </p>
              <button className="account-button mt-3" onClick={retry} type="button">Retry</button>
            </div>
          )}
          {result.status === 'ready' && result.events.length > 0 && (
            <ul aria-labelledby="events-heading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="list">
              {result.events.map(event => (
                <EventCard
                  key={event.id}
                  accessToken={accessToken}
                  event={event}
                  onBooked={handleBooked}
                  onDeleted={handleDeleted}
                  onEdit={onEditEvent ? () => onEditEvent(event) : undefined}
                  onSeatsAdded={handleSeatsAdded}
                  onSessionExpired={onSessionExpired}
                />
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  )
}

export default UpcomingEvents
