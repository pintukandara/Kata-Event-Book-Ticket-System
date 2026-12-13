function Home({ onRegister, onSignIn }) {
  return (
    <main className="min-h-dvh bg-white px-5 py-16 text-ink sm:py-24">
      <div className="mx-auto max-w-lg">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Event Ticketing System
        </h1>
        <p className="mt-3 text-base text-ink/85">Sign in to view upcoming events.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="account-button" onClick={onSignIn} type="button">Sign in</button>
          <button className="account-button account-button-secondary" onClick={onRegister} type="button">
            Create account
          </button>
        </div>
      </div>
    </main>
  )
}

export default Home
