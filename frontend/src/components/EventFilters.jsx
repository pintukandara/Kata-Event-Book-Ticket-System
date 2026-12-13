import { useState } from 'react'

const categories = [
  ['concert', 'Concert'],
  ['conference', 'Conference'],
  ['sports', 'Sports'],
  ['theatre', 'Theatre'],
]

const rangeFields = [
  { name: 'min_price', label: 'Minimum price', type: 'number', min: 0, step: 'any' },
  { name: 'max_price', label: 'Maximum price', type: 'number', min: 0, step: 'any' },
  { name: 'start_date', label: 'Start date', type: 'date' },
  { name: 'end_date', label: 'End date', type: 'date' },
]

function validateRanges({ min_price, max_price, start_date, end_date }) {
  if (min_price !== undefined && max_price !== undefined && Number(min_price) > Number(max_price)) {
    return 'Maximum price must be at least the minimum price.'
  }
  if (start_date && end_date && start_date > end_date) {
    return 'End date must be on or after the start date.'
  }
  return ''
}

function EventFilters({ onApply, onClear }) {
  const [error, setError] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    const filters = Object.fromEntries(
      Array.from(new FormData(event.currentTarget), ([key, value]) => [key, value.trim()])
        .filter(([, value]) => value !== ''),
    )
    const rangeError = validateRanges(filters)
    setError(rangeError)
    if (!rangeError) onApply(filters)
  }

  function handleReset() {
    setError('')
    onClear()
  }

  return (
    <form
      aria-label="Event filters"
      className="space-y-4 rounded-xl border border-panel/15 bg-paper p-4 sm:p-5"
      onSubmit={handleSubmit}
      onReset={handleReset}
      role="search"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block min-w-0 flex-1 text-sm font-medium">
          Event name
          <input className="account-input mt-1.5" name="name" type="search" />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button className="account-button" type="submit">Search events</button>
          <button className="account-button account-button-secondary" type="reset">Clear filters</button>
        </div>
      </div>
      <details className="border-t border-panel/15 pt-3">
        <summary className="cursor-pointer text-sm font-semibold text-action">More filters</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-sm font-medium">
            Venue
            <input className="account-input mt-1.5" name="venue" />
          </label>
          <label className="block text-sm font-medium">
            Category
            <select className="account-input mt-1.5" name="category">
              <option value="">All categories</option>
              {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {rangeFields.map(({ name, label, ...attributes }) => (
            <label className="block min-w-0 text-sm font-medium" key={name}>
              {label}
              <input className="account-input mt-1.5" name={name} {...attributes} />
            </label>
          ))}
        </div>
      </details>
      {error && <p className="text-sm text-error" role="alert">{error}</p>}
    </form>
  )
}

export default EventFilters
