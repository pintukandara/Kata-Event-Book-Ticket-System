import pytest
from rest_framework.test import APIClient
from django.contrib.auth.models import User
from booking.models import Event
from datetime import time,timezone,timedelta
from django.utils import timezone

@pytest.mark.django_db
def test_booking_for_event():
    
    client = APIClient()

    booking_data = {
        
        "tickets":2
    }
    event_data = {
        "event_name": "A Gala Day",
        "event_venue": "Sri Ganganagar",
        "event_category": "theatre",
        "event_date": (
            timezone.now() + timedelta(days=10)
        ).isoformat(),
        "event_available_seats": 500,
        "event_ticket_price": "100.00"
    }
    event = Event.objects.create(**event_data)


    response = client.post(
        f"/api/events/{event.pk}/booking",
        booking_data,
        format='json'

    )
    assert response.status_code == 201
