import axios from 'axios'
import { useEffect, useState } from 'react'

const eventTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})

function EventCard({ event }) {
  const seats = event.event_available_seats
  const seatLabel = seats === 1 ? '1 seat' : `${seats} seats`

  return (
    <li className="min-w-0">
      <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-panel/15 bg-paper">
        <div className="grow px-5 pt-6 pb-5 sm:px-6">
          <p className="text-sm font-semibold text-action">
            {event.event_category.charAt(0).toUpperCase() + event.event_category.slice(1)}
          </p>
          <h2 className="mt-3 font-display text-3xl leading-tight wrap-anywhere">
            {event.event_name}
          </h2>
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
      </article>
    </li>
  )
}

function UpcomingEvents({ session, onSignOut, onSessionExpired }) {
  const { accessToken, username } = session
  const [result, setResult] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function loadEvents() {
      try {
        const { data } = await axios.get('/api/events', {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal,
          timeout: 10_000,
        })
        if (signal.aborted) return
        if (!Array.isArray(data)) {
          setResult({ status: 'error' })
          return
        }
        setResult({ status: 'ready', events: data })
      } catch (error) {
        if (signal.aborted) return
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          onSessionExpired()
          return
        }
        setResult({ status: 'error' })
      }
    }

    loadEvents()
    return () => controller.abort()
  }, [accessToken, attempt, onSessionExpired])

  function retry() {
    setResult({ status: 'loading' })
    setAttempt(count => count + 1)
  }

  return (
    <div className="min-h-dvh bg-page text-ink">
      <header className="bg-panel text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <p className="font-display text-2xl tracking-tight sm:text-3xl">Event tickets</p>
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
            <p role="status" className="min-w-0 text-sm wrap-anywhere text-white/85">Signed in as {username}.</p>
            <button
              className="shrink-0 rounded-lg border border-white/45 px-3 py-2 text-sm font-medium hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white"
              onClick={onSignOut}
              type="button"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-14">
        <h1 id="events-heading" className="font-display text-4xl leading-tight tracking-tight sm:text-6xl">
          Upcoming events
        </h1>
        <div className="mt-6 sm:mt-8">
          <div aria-live="polite" className="text-ink/85">
            {result.status === 'loading' && 'Loading upcoming events…'}
            {result.status === 'ready' && result.events.length === 0 && 'No upcoming events.'}
          </div>
          {result.status === 'error' && (
            <div className="rounded-xl border border-error/25 bg-paper p-5">
              <p role="alert" className="text-error">Could not load upcoming events.</p>
              <button
                className="mt-3 rounded-lg bg-action px-4 py-2 text-white hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-action"
                onClick={retry}
                type="button"
              >
                Retry
              </button>
            </div>
          )}
          {result.status === 'ready' && result.events.length > 0 && (
            <ul aria-labelledby="events-heading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="list">
              {result.events.map(event => <EventCard key={event.id} event={event} />)}
            </ul>
          )}
        </div>
      </main>
    </div>
  )
}

export default UpcomingEvents
