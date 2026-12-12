from django.contrib.auth.models import User
from rest_framework.test import APIClient
from booking.models import Event
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone

import pytest


@pytest.mark.django_db
def test_update_events_only_admin():
    client = APIClient()

    admin_data = {
        "username":"admin",
        "email":"admin@example.com",
        "password":"ExamplePassword123",
        "is_staff":True
    }

    user = User.objects.create_user(**admin_data)
    client.force_authenticate(user=user)
    event1 = Event.objects.create(
    event_name="A Gala Day",
    event_venue="Sri Ganganagar",
    event_category="theatre",
    event_date=timezone.now() + timedelta(days=10),
    event_ticket_price=Decimal("1000.00"),
    event_available_seats=500
)

    updated_data = {
            "event_name":"Gala Night",
            "event_venue":"Islamabad,Pakistan",
            "event_category":"theatre",
            "event_date":timezone.now() + timedelta(days=10),
            "event_ticket_price":Decimal("1000.00"),
            "event_available_seats":800

    }




    response = client.put(
        f"/api/events/{event1.pk}",
        updated_data,
        format='json'

    )
    assert response.status_code == 200
    event1.refresh_from_db()
    assert event1.event_name == updated_data['event_name']
    assert Event.objects.count() == 1
