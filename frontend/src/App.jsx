import axios from 'axios'
import { useState } from 'react'
import './App.css'

const unavailableMessage = 'Sign-in is temporarily unavailable. Try again.'

function App() {
  const [session, setSession] = useState(null)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    const fields = new FormData(event.currentTarget)
    const username = fields.get('username').trim()
    const password = fields.get('password')

    setError('')
    if (!username) {
      setError('Enter your username.')
      return
    }

    setIsSubmitting(true)
    try {
      const { data } = await axios.post('/api/auth/login', { username, password }, {
        timeout: 10_000,
      })
      const accessToken = data?.access
      if (typeof accessToken !== 'string' || !accessToken.trim()) {
        setError(unavailableMessage)
        return
      }
      setSession({ username, accessToken })
    } catch (requestError) {
      const invalidCredentials = axios.isAxiosError(requestError) &&
        requestError.response?.status === 401
      setError(invalidCredentials ? 'Incorrect username or password.' : unavailableMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-page px-4 py-10 text-ink sm:px-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-paper shadow-xl shadow-panel/10 md:grid-cols-[2fr_3fr]">
        <div className="ticket-stub flex items-center bg-panel px-7 py-8 text-white sm:px-10 md:min-h-112 md:px-11">
          <p className="font-display text-4xl leading-none tracking-tight md:text-6xl">
            Event tickets
          </p>
        </div>

        <section aria-labelledby="signin-title" className="min-w-0 self-center px-7 py-10 sm:px-10 md:p-14">
          <h1 id="signin-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {session ? 'Your account' : 'Sign in'}
          </h1>

          {session ? (
            <div className="mt-6 space-y-5">
              <p role="status" className="wrap-anywhere text-ink/85">Signed in as {session.username}.</p>
              <button className="account-button" type="button" onClick={() => setSession(null)}>
                Sign out
              </button>
            </div>
          ) : (
            <form className="mt-7 space-y-5" onSubmit={handleSubmit} aria-busy={isSubmitting}>
              <div>
                <label className="mb-2 block text-sm font-medium" htmlFor="username">Username</label>
                <input
                  autoComplete="username"
                  className="account-input"
                  id="username"
                  name="username"
                  required
                  type="text"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium" htmlFor="password">Password</label>
                <input
                  autoComplete="current-password"
                  className="account-input"
                  id="password"
                  name="password"
                  required
                  type="password"
                />
              </div>
              {error && <p role="alert" className="text-sm font-medium text-error">{error}</p>}
              <button className="account-button" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}

export default App
