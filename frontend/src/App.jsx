import axios from 'axios'
import { useCallback, useState } from 'react'
import CreateEvent from './pages/CreateEvent.jsx'
import EditEvent from './pages/EditEvent.jsx'
import Home from './pages/Home.jsx'
import MyBookings from './pages/MyBookings.jsx'
import UpcomingEvents from '../src/pages/UpcomingEvents.jsx'
import './App.css'

const signInUnavailable = 'Sign-in is temporarily unavailable. Try again.'
const registrationUnavailable = 'Could not create the account. Try again.'

function readRegistrationErrors(response) {
  const errors = {}
  if (response?.status === 400) {
    for (const name of ['username', 'email', 'password']) {
      const messages = response.data?.[name]
      if (Array.isArray(messages) && typeof messages[0] === 'string') {
        errors[name] = messages[0]
      }
    }
  }
  return errors
}

function App() {
  const [page, setPage] = useState('home')
  const [session, setSession] = useState(null)
  const [viewingBookings, setViewingBookings] = useState(false)
  const [editor, setEditor] = useState(null)
  const [eventNotice, setEventNotice] = useState('')
  const [registeredUsername, setRegisteredUsername] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const registering = page === 'register'

  function openPage(nextPage) {
    setError('')
    setFieldErrors({})
    setRegisteredUsername('')
    setPage(nextPage)
  }

  const signOut = useCallback(() => {
    setSession(null)
    setViewingBookings(false)
    setPage('signIn')
    setEditor(null)
    setEventNotice('')
  }, [])

  const handleSessionExpired = useCallback(() => {
    signOut()
    setError('Your session expired. Sign in again.')
  }, [signOut])

  function openEditor(nextEditor) {
    setEventNotice('')
    setEditor(nextEditor)
  }

  function finishEditing(message) {
    setEventNotice(message)
    setEditor(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    const fields = new FormData(event.currentTarget)
    const username = fields.get('username').trim()
    const password = fields.get('password')
    setError('')
    setFieldErrors({})

    if (!username) {
      setFieldErrors({ username: 'Enter your username.' })
      return
    }

    const credentials = { username, password }
    const path = registering ? '/api/auth/register' : '/api/auth/login'
    const payload = registering ? { ...credentials, email: fields.get('email').trim() } : credentials

    setIsSubmitting(true)
    try {
      const { data, status } = await axios.post(path, payload, { timeout: 10_000 })
      if (registering) {
        if (status !== 201) {
          setError(registrationUnavailable)
          return
        }
        setRegisteredUsername(username)
        setPage('signIn')
        return
      }

      const accessToken = data?.access
      if (typeof accessToken !== 'string' || !accessToken.trim()) {
        setError(signInUnavailable)
        return
      }
      setRegisteredUsername('')
      setSession({ username, accessToken, isStaff: data.is_staff === true })
    } catch (requestError) {
      const response = axios.isAxiosError(requestError) ? requestError.response : undefined
      if (registering) {
        const errors = readRegistrationErrors(response)
        if (Object.keys(errors).length) setFieldErrors(errors)
        else setError(registrationUnavailable)
      } else {
        setError(response?.status === 401 ? 'Incorrect username or password.' : signInUnavailable)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  if (session?.isStaff && editor) {
    const editorProps = {
      accessToken: session.accessToken,
      onBack: () => setEditor(null),
      onSessionExpired: handleSessionExpired,
    }
    if (editor.mode === 'edit') {
      return <EditEvent {...editorProps} event={editor.event} onUpdated={() => finishEditing('Event updated.')} />
    }
    return <CreateEvent {...editorProps} onCreated={() => finishEditing('Event created.')} />
  }

  if (session && viewingBookings) {
    return (
      <MyBookings
        accessToken={session.accessToken}
        onBack={() => setViewingBookings(false)}
        onSessionExpired={handleSessionExpired}
      />
    )
  }

  if (session) {
    return (
      <UpcomingEvents
        eventNotice={eventNotice}
        onCreateEvent={session.isStaff ? () => openEditor({ mode: 'create' }) : undefined}
        onEditEvent={session.isStaff ? event => openEditor({ mode: 'edit', event }) : undefined}
        onEventDeleted={() => setEventNotice('Event deleted.')}
        onSessionExpired={handleSessionExpired}
        onSignOut={signOut}
        onViewBookings={() => setViewingBookings(true)}
        session={session}
      />
    )
  }

  if (page === 'home') {
    return <Home onRegister={() => openPage('register')} onSignIn={() => openPage('signIn')} />
  }

  const submitLabel = registering ? 'Create account' : 'Sign in'
  const pendingLabel = registering ? 'Creating account…' : 'Signing in…'
  const authFields = [{ name: 'username', label: 'Username', type: 'text', autoComplete: 'username' }]
  if (registering) {
    authFields.push({ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' })
  }
  authFields.push({
    name: 'password',
    label: 'Password',
    type: 'password',
    autoComplete: registering ? 'new-password' : 'current-password',
  })

  return (
    <main className="min-h-dvh bg-white px-5 py-12 text-ink sm:py-16">
      <section aria-labelledby="auth-title" className="mx-auto max-w-sm">
        <button className="account-link" disabled={isSubmitting} onClick={() => openPage('home')} type="button">
          Back to home
        </button>
        <h1 id="auth-title" className="mt-5 text-3xl font-semibold tracking-tight">
          {submitLabel}
        </h1>
        {registeredUsername && !error && (
          <p role="status" className="mt-3 text-sm text-ink/85">
            Account created. Sign in to view upcoming events.
          </p>
        )}
        <form key={page} className="mt-6 space-y-4" onSubmit={handleSubmit} aria-busy={isSubmitting}>
          {authFields.map(({ name, label, type, autoComplete }) => (
            <div key={name}>
              <label className="mb-1.5 block text-sm font-medium" htmlFor={name}>{label}</label>
              <input
                aria-describedby={fieldErrors[name] ? `${name}-error` : undefined}
                aria-invalid={fieldErrors[name] ? true : undefined}
                autoComplete={autoComplete}
                className="account-input"
                defaultValue={name === 'username' ? registeredUsername : undefined}
                id={name}
                name={name}
                required
                type={type}
              />
              {fieldErrors[name] && (
                <p id={`${name}-error`} role="alert" className="mt-1.5 text-sm text-error">
                  {fieldErrors[name]}
                </p>
              )}
            </div>
          ))}
          {error && <p role="alert" className="text-sm text-error">{error}</p>}
          <button className="account-button w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? pendingLabel : submitLabel}
          </button>
        </form>
        <button
          className="account-link mt-4"
          disabled={isSubmitting}
          onClick={() => openPage(registering ? 'signIn' : 'register')}
          type="button"
        >
          {registering ? 'Sign in instead' : 'Create account'}
        </button>
      </section>
    </main>
  )
}

export default App
