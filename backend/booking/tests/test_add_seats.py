from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from booking.models import Event


pytestmark = pytest.mark.django_db


@pytest.fixture
def events():
    fields = {
        "event_venue": "Test Venue",
        "event_category": Event.Category.CONCERT,
        "event_date": timezone.now() + timedelta(days=1),
        "event_ticket_price": Decimal("50.00"),
        "event_available_seats": 100,
    }
    target = Event.objects.create(event_name="Target Event", **fields)
    other = Event.objects.create(event_name="Other Event", **fields)
    return target, other


@pytest.fixture
def admin_client():
    client = APIClient()
    admin = User.objects.create_user(username="seat_admin", is_staff=True)
    client.force_authenticate(user=admin)
    return client


def test_admin_adds_seats_to_the_requested_event(admin_client, events):
    target, other = events
    target_before = Event.objects.values().get(pk=target.pk)
    other_before = Event.objects.values().get(pk=other.pk)
    url = f"/api/events/{target.pk}/add-seats"

    response = admin_client.post(url, {"seats": 50}, format="json")

    assert response.status_code == 200
    assert response.json()["id"] == target.pk
    assert response.json()["event_available_seats"] == 150
    assert Event.objects.values().get(pk=target.pk) == {
        **target_before, "event_available_seats": 150,
    }
    assert Event.objects.values().get(pk=other.pk) == other_before

    response = admin_client.post(url, {"seats": 2}, format="json")

    assert response.status_code == 200
    assert response.json()["event_available_seats"] == 152
    target.refresh_from_db()
    assert target.event_available_seats == 152


@pytest.mark.parametrize(
    "payload",
    [
        {}, {"seats": 0}, {"seats": -1}, {"seats": 1.5},
        {"seats": True}, {"seats": None}, {"seats": "invalid"}, {"seats": 10**25},
    ],
)
def test_invalid_seat_addition_preserves_the_current_count(admin_client, events, payload):
    target, _ = events

    response = admin_client.post(f"/api/events/{target.pk}/add-seats", payload, format="json")

    assert response.status_code == 400
    assert "seats" in response.json()
    target.refresh_from_db()
    assert target.event_available_seats == 100


@pytest.mark.parametrize("authenticated, expected_status", [(True, 403), (False, 401)])
def test_non_admin_cannot_add_seats(events, authenticated, expected_status):
    target, _ = events
    client = APIClient()
    if authenticated:
        client.force_authenticate(user=User.objects.create_user(username="ordinary_reader"))

    response = client.post(f"/api/events/{target.pk}/add-seats", {"seats": 50}, format="json")

    assert response.status_code == expected_status
    target.refresh_from_db()
    assert target.event_available_seats == 100


def test_adding_seats_to_a_missing_event_returns_404(admin_client, events):
    target, other = events
    missing_id = max(target.pk, other.pk) + 1

    response = admin_client.post(
        f"/api/events/{missing_id}/add-seats", {"seats": 50}, format="json"
    )

    assert response.status_code == 404
    assert "detail" in response.json()
    assert Event.objects.count() == 2
    assert not Event.objects.exclude(event_available_seats=100).exists()


def test_add_seats_rejects_a_total_that_exceeds_the_database_limit(admin_client, events):
    target, _ = events
    _, limit = connection.ops.integer_field_range("PositiveIntegerField")
    Event.objects.filter(pk=target.pk).update(event_available_seats=limit - 1)
    url = f"/api/events/{target.pk}/add-seats"

    response = admin_client.post(url, {"seats": 1}, format="json")
    assert response.status_code == 200
    assert response.json()["event_available_seats"] == limit

    response = admin_client.post(url, {"seats": 1}, format="json")

    assert response.status_code == 400
    assert "seats" in response.json()
    target.refresh_from_db()
    assert target.event_available_seats == limit
