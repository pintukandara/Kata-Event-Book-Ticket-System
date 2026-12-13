import { updateEvent } from '../api/eventApi.js'
import { EventForm } from './CreateEvent.jsx'

function EditEvent({ event, accessToken, onBack, onUpdated, onSessionExpired }) {
  return (
    <EventForm
      initialEvent={event}
      onBack={onBack}
      onSave={details => updateEvent(event.id, details, accessToken)}
      onSaved={onUpdated}
      onSessionExpired={onSessionExpired}
    />
  )
}

export default EditEvent
