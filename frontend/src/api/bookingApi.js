import axios from 'axios'

function bookingRequestOptions(accessToken, signal) {
  return {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 10_000,
    signal,
  }
}

export function bookEvent(eventId, tickets, accessToken, signal) {
  return axios.post(`/api/events/${eventId}/book`, { tickets }, bookingRequestOptions(accessToken, signal))
}

export function getMyBookings(accessToken, signal) {
  return axios.get('/api/bookings/me', bookingRequestOptions(accessToken, signal))
}

export function cancelBooking(bookingId, accessToken, signal) {
  return axios.post(`/api/bookings/${bookingId}/cancel`, null, bookingRequestOptions(accessToken, signal))
}
