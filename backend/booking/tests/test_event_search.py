import pytest
from datetime import timedelta
from django.utils import timezone
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from decimal import Decimal
from booking.models import Event


@pytest.mark.django_db
def test_search_events_by_name():

    # Arrange
    client = APIClient()

    user = User.objects.create_user(
        username="testuser",
        password="TestPassword123"
    )

    client.force_authenticate(user=user)

    # Create two events with different names
    event1 = Event.objects.create(
    event_name="A Gala Day",
    event_venue="Sri Ganganagar",
    event_category="theatre",
    event_date=timezone.now() + timedelta(days=10),
    event_ticket_price=Decimal("1000.00"),
    event_available_seats=500
)

    event2 = Event.objects.create(
    event_name="Python Conference",
    event_venue="Jaipur",
    event_category="conference",
    event_date=timezone.now() + timedelta(days=15),
    event_ticket_price=Decimal("500.00"),
    event_available_seats=200
)


    # Act
    response = client.get(
        "/api/events/search",
        {"name": "gala"}
    )

    # Assert
    assert response.status_code == 200
    assert len(response.data) == 1
    assert response.data[0]["event_name"] == "A Gala Day"

@pytest.mark.django_db
def test_search_events_by_venue():

    client = APIClient()
    user = User.objects.create_user(
        username="testuser",
        password="TestPassword123"
    )

    client.force_authenticate(user=user)

        # Create two events with different names
    event1 = Event.objects.create(
    event_name="A Gala Day",
    event_venue="Sri Ganganagar",
    event_category="theatre",
    event_date=timezone.now() + timedelta(days=10),
    event_ticket_price=Decimal("1000.00"),
    event_available_seats=500
)

    event2 = Event.objects.create(
    event_name="Python Conference",
    event_venue="Jaipur",
    event_category="conference",
    event_date=timezone.now() + timedelta(days=15),
    event_ticket_price=Decimal("500.00"),
    event_available_seats=200
)
    response = client.get(
        "/api/events/search",
        {"venue": "Jaipur"}
    )
    # Assert
    assert response.status_code == 200
    assert len(response.data) == 1
    assert response.data[0]["event_name"] == "Python Conference"

@pytest.mark.django_db
def test_search_events_by_category():

    client = APIClient()
    user = User.objects.create_user(
        username="testuser",
        password="TestPassword123"
    )

    client.force_authenticate(user=user)

        # Create two events with different names
    event1 = Event.objects.create(
    event_name="A Gala Day",
    event_venue="Sri Ganganagar",
    event_category="theatre",
    event_date=timezone.now() + timedelta(days=10),
    event_ticket_price=Decimal("1000.00"),
    event_available_seats=500
)

    event2 = Event.objects.create(
    event_name="Python Conference",
    event_venue="Jaipur",
    event_category="conference",
    event_date=timezone.now() + timedelta(days=15),
    event_ticket_price=Decimal("500.00"),
    event_available_seats=200
)
    response = client.get(
        "/api/events/search",
        {"category": "conference"}
    )
    # Assert
    assert response.status_code == 200
    assert len(response.data) == 1
    assert response.data[0]["event_name"] == "Python Conference"
