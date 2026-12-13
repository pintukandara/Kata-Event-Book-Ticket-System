import axios from 'axios'
import { useState } from 'react'
import { createEvent } from '../api/eventApi.js'

const categories = {
  concert: 'Concert',
  conference: 'Conference',
  sports: 'Sports',
  theatre: 'Theatre',
}

const eventFields = [
  { name: 'event_name', label: 'Event name', type: 'text', maxLength: 50 },
  { name: 'event_venue', label: 'Venue', type: 'text', maxLength: 50 },
  { name: 'event_category', label: 'Category' },
  { name: 'event_date', label: 'Start date and time', type: 'datetime-local', hint: 'Use your local time.' },
  { name: 'event_ticket_price', label: 'Ticket price', type: 'number', min: 0, step: '0.01' },
  { name: 'event_available_seats', label: 'Available seats', type: 'number', min: 0, step: 1 },
]

function localDateTime(timestamp) {
  const date = new Date(timestamp)
  const localTime = date.getTime() - date.getTimezoneOffset() * 60_000
  return new Date(localTime).toISOString().slice(0, 16)
}

export function EventForm({ initialEvent, onBack, onSave, onSaved, onSessionExpired }) {
  const editing = Boolean(initialEvent)
  const action = editing ? 'edit' : 'create'
  const title = editing ? 'Edit event' : 'Create event'
  const unavailableMessage = `Could not ${action} the event. Try again.`
  const [startChanged, setStartChanged] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    setFieldErrors({})
    setError('')
    const fields = new FormData(event.currentTarget)
    const start = new Date(fields.get('event_date'))
    const seats = Number(fields.get('event_available_seats'))
    if (Number.isNaN(start.getTime())) {
      setFieldErrors({ event_date: 'Enter a valid start date and time.' })
      return
    }
    if (!Number.isSafeInteger(seats) || seats < 0) {
      setFieldErrors({ event_available_seats: 'Enter a valid whole number of seats.' })
      return
    }

    const eventDate = editing && !startChanged ? initialEvent.event_date : start.toISOString()
    const payload = {
      event_name: fields.get('event_name').trim(),
      event_venue: fields.get('event_venue').trim(),
      event_category: fields.get('event_category'),
      event_date: eventDate,
      event_ticket_price: fields.get('event_ticket_price'),
      event_available_seats: seats,
    }

    setIsSubmitting(true)
    try {
      const response = await onSave(payload)
      if (response.status === (editing ? 200 : 201)) onSaved()
      else setError(unavailableMessage)
    } catch (requestError) {
      const response = axios.isAxiosError(requestError) ? requestError.response : undefined
      if (response?.status === 401) {
        onSessionExpired()
        return
      }
      if (response?.status === 400) {
        const errors = {}
        for (const { name } of eventFields) {
          const messages = response.data?.[name]
          if (Array.isArray(messages) && typeof messages[0] === 'string') {
            errors[name] = messages[0]
          }
        }
        if (Object.keys(errors).length) {
          setFieldErrors(errors)
          return
        }
      }
      setError(response?.status === 403 ? `Only admins can ${action} events.` : unavailableMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-dvh bg-white px-5 py-10 text-ink sm:py-14">
      <section aria-labelledby="event-form-title" className="mx-auto max-w-md">
        <button className="account-link" disabled={isSubmitting} onClick={onBack} type="button">
          Back to events
        </button>
        <h1 id="event-form-title" className="mt-5 text-3xl font-semibold tracking-tight">{title}</h1>
        <form className="mt-6 space-y-4" onSubmit={handleSubmit} aria-busy={isSubmitting}>
          {eventFields.map(({ name, label, hint, ...inputAttributes }) => {
            const message = fieldErrors[name]
            const isStartField = name === 'event_date'
            const defaultValue = editing && isStartField ? localDateTime(initialEvent.event_date) : initialEvent?.[name] ?? ''
            const inputProps = {
              id: name,
              name,
              className: 'account-input',
              required: true,
              'aria-invalid': message ? true : undefined,
              'aria-describedby': message ? `${name}-error` : hint ? `${name}-hint` : undefined,
            }
            return (
              <div key={name}>
                <label className="mb-1.5 block text-sm font-medium" htmlFor={name}>{label}</label>
                {name === 'event_category' ? (
                  <select {...inputProps} defaultValue={defaultValue}>
                    <option value="" disabled>Choose a category</option>
                    {Object.entries(categories).map(([value, title]) => (
                      <option key={value} value={value}>{title}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...inputProps}
                    {...inputAttributes}
                    defaultValue={defaultValue}
                    onChange={editing && isStartField ? () => setStartChanged(true) : undefined}
                  />
                )}
                {message ? (
                  <p id={`${name}-error`} role="alert" className="mt-1.5 text-sm text-error">{message}</p>
                ) : hint && <p id={`${name}-hint`} className="mt-1.5 text-sm text-ink/75">{hint}</p>}
              </div>
            )
          })}
          {error && <p role="alert" className="text-sm text-error">{error}</p>}
          <button className="account-button w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving event…' : 'Save event'}
          </button>
        </form>
      </section>
    </main>
  )
}

function CreateEvent({ accessToken, onBack, onCreated, onSessionExpired }) {
  return (
    <EventForm
      onBack={onBack}
      onSave={details => createEvent(details, accessToken)}
      onSaved={onCreated}
      onSessionExpired={onSessionExpired}
    />
  )
}

export default CreateEvent
