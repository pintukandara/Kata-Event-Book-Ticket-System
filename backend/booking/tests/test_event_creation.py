import pytest
from decimal import Decimal
from datetime import timedelta

from django.utils import timezone
from django.contrib.auth.models import User
from rest_framework.test import APIClient

from booking.models import Event

@pytest.mark.django_db
def test_successful_event_creation():

    # Arrange
    client = APIClient()

    event_data = {

        "event_name": "A Gala Day",
        "event_venue": "Sri Ganganagar",
        "event_category": "theatre",
        "event_date": (
            timezone.now() + timedelta(days=10)
        ).isoformat(),
        "event_available_seats": 500,
        "event_ticket_price": "1000.00"
    }

    admin_data = {
        "username": "testadmin",
        "email": "admin@example.com",
        "password": "ExamplePassword123",
        "is_staff": True
    }

    user = User.objects.create_user(**admin_data)

    client.force_authenticate(user=user)

    initial_count = Event.objects.count()

    # Act
    response = client.post(
        "/api/events",
        event_data,
        format="json"
    )

    # Assert
    assert response.status_code == 201

    assert Event.objects.count() == initial_count + 1

    event = Event.objects.get(
        event_code=response.data["event_code"]
    )

    assert response.data["event_code"] == event.event_code

    assert event.event_name == event_data["event_name"]
    assert event.event_venue == event_data["event_venue"]
    assert event.event_category == event_data["event_category"]
    assert event.event_available_seats == 500
    assert event.event_ticket_price == Decimal("1000.00")


@pytest.mark.django_db
def test_invalid_event_creation_does_not_save_event():
    client = APIClient()
    admin = User.objects.create_user(
        username="validation_admin",
        password="ExamplePassword123",
        is_staff=True,
    )
    client.force_authenticate(user=admin)
    initial_count = Event.objects.count()

    response = client.post("/api/events", {}, format="json")

    assert response.status_code == 400
    assert "event_name" in response.data
    assert Event.objects.count() == initial_count


@pytest.mark.django_db
@pytest.mark.parametrize("duplicate", [True, False])
def test_create_rejects_duplicate_code_and_keeps_codes_server_generated(duplicate):
    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username="code_admin", is_staff=True))
    data = {
        "event_name": "Original Event",
        "event_venue": "Auditorium",
        "event_category": "theatre",
        "event_date": timezone.now() + timedelta(days=10),
        "event_available_seats": 10,
        "event_ticket_price": "12.50",
    }
    existing = Event.objects.create(**data)
    supplied_code = existing.event_code if duplicate else "CLIENT-DRAFT-CODE"
    original = Event.objects.values().get(pk=existing.pk)

    response = client.post(
        "/api/events",
        {**data, "event_name": "New Event", "event_code": supplied_code},
        format="json",
    )

    if duplicate:
        assert response.status_code == 400
        assert response.data["event_code"] == ["An event with this code already exists."]
        assert Event.objects.count() == 1
    else:
        assert response.status_code == 201
        assert response.data["event_code"].startswith("EVT-")
        assert response.data["event_code"] != supplied_code
        assert Event.objects.count() == 2
    assert Event.objects.values().get(pk=existing.pk) == original


@pytest.mark.django_db
def test_normal_user_event_creation():
    client = APIClient()
    # Prepared mock data
    normal_user_data = {
        "username":"Rinku",
        "email":"rinku@example.com",
        "password":"ExamplePassword123"
    }
    event_data = {

        "event_name": "A Gala Day",
        "event_venue": "Sri Ganganagar",
        "event_category": "theatre",
        "event_date": (
            timezone.now() + timedelta(days=10)
        ).isoformat(),
        "event_available_seats": 500,
        "event_ticket_price": "1000.00"
    }
    user = User.objects.create_user(**normal_user_data)
    client.force_authenticate(user=user)

    response = client.post(
        '/api/events',
        event_data,
        format='json'

    )
    assert response.status_code == 403
    assert not Event.objects.filter(
        event_name=event_data["event_name"]
    ).exists()


@pytest.mark.django_db
def test_ananmous_user_event_creation():
    client = APIClient()
    event_data = {

        "event_name": "A Gala Day",
        "event_venue": "Sri Ganganagar",
        "event_category": "theatre",
        "event_date": (
            timezone.now() + timedelta(days=10)
        ).isoformat(),
        "event_available_seats": 500,
        "event_ticket_price": "1000.00"
    }
    response = client.post(
        '/api/events',
        event_data,
        format='json'
    )

    assert response.status_code == 401
    assert not Event.objects.filter(
        event_name=event_data["event_name"]
    ).exists()


@pytest.mark.django_db
def test_event_creation_with_negative_ticket_price():

    # Arrange
    client = APIClient()

    admin_data = {
        "username": "testadmin",
        "email": "admin@example.com",
        "password": "ExamplePassword123",
        "is_staff": True
    }

    user = User.objects.create_user(**admin_data)
    client.force_authenticate(user=user)

    event_data = {
        "event_name": "A Gala Day",
        "event_venue": "Sri Ganganagar",
        "event_category": "theatre",
        "event_date": (
            timezone.now() + timedelta(days=10)
        ).isoformat(),
        "event_available_seats": 500,
        "event_ticket_price": "-100.00"
    }

    initial_count = Event.objects.count()

    # Act
    response = client.post(
        "/api/events",
        event_data,
        format="json"
    )

    # Assert
    assert response.status_code == 400
    assert "event_ticket_price" in response.data
    assert Event.objects.count() == initial_count


@pytest.mark.django_db
@pytest.mark.parametrize(
    "field, invalid_value",
    [
        pytest.param("event_date", "2000-01-01T00:00:00Z", id="past-date"),
        pytest.param("event_available_seats", -1, id="negative-seats"),
        pytest.param("event_category", "invalid-category", id="invalid-category"),
    ],
)
def test_event_creation_rejects_invalid_fields(field, invalid_value):
    client = APIClient()
    admin = User.objects.create_user(
        username="validation_admin",
        password="ExamplePassword123",
        is_staff=True,
    )
    client.force_authenticate(user=admin)
    event_data = {
        "event_name": "Validation Conference",
        "event_venue": "Test Venue",
        "event_category": "conference",
        "event_date": (timezone.now() + timedelta(days=10)).isoformat(),
        "event_available_seats": 100,
        "event_ticket_price": "500.00",
    }
    event_data[field] = invalid_value
    initial_count = Event.objects.count()

    response = client.post("/api/events", event_data, format="json")

    assert response.status_code == 400
    assert field in response.data
    assert Event.objects.count() == initial_count
