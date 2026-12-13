import axios from 'axios'

function eventRequestOptions(accessToken, signal) {
  return {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 10_000,
    signal,
  }
}

export function createEvent(event, accessToken) {
  return axios.post('/api/events', event, eventRequestOptions(accessToken))
}

export function updateEvent(id, event, accessToken) {
  return axios.put(`/api/events/${id}`, event, eventRequestOptions(accessToken))
}

export function addEventSeats(id, seats, accessToken, signal) {
  return axios.post(`/api/events/${id}/add-seats`, { seats }, eventRequestOptions(accessToken, signal))
}

export function deleteEvent(id, accessToken, signal) {
  return axios.delete(`/api/events/${id}`, eventRequestOptions(accessToken, signal))
}

export function listEvents(accessToken, signal, filters = {}) {
  const options = eventRequestOptions(accessToken, signal)
  if (Object.keys(filters).length === 0) return axios.get('/api/events', options)
  return axios.get('/api/events/search', { ...options, params: filters })
}
