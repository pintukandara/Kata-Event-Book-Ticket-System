from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from booking.models import Event


def _create_event(name, event_date):
    return Event.objects.create(
        event_name=name,
        event_venue="Test Venue",
        event_category="conference",
        event_date=event_date,
        event_ticket_price=Decimal("500.00"),
        event_available_seats=100,
    )


@pytest.mark.django_db
@pytest.mark.parametrize("is_staff", [False, True], ids=["normal-user", "admin"])
def test_authenticated_users_list_only_upcoming_events_in_date_order(is_staff):
    client = APIClient()
    user = User.objects.create_user(username="event_reader", is_staff=is_staff)
    client.force_authenticate(user=user)
    now = timezone.now()
    later_event = _create_event("Later Conference", now + timedelta(days=2))
    earlier_event = _create_event("Earlier Conference", now + timedelta(days=1))
    _create_event("Past Conference", now - timedelta(days=1))

    response = client.get("/api/events/")

    assert response.status_code == 200
    events = response.json()
    assert [event["id"] for event in events] == [earlier_event.id, later_event.id]
    assert events[0]["event_name"] == earlier_event.event_name
    assert events[0]["event_code"] == earlier_event.event_code
    assert events[0]["event_ticket_price"] == "500.00"


@pytest.mark.django_db
def test_event_listing_returns_empty_list_when_no_events_are_upcoming():
    client = APIClient()
    user = User.objects.create_user(username="event_reader")
    client.force_authenticate(user=user)
    _create_event("Past Conference", timezone.now() - timedelta(days=1))

    response = client.get("/api/events/")

    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.django_db
def test_event_listing_excludes_event_starting_at_current_time():
    client = APIClient()
    admin = User.objects.create_user(username="event_admin", is_staff=True)
    client.force_authenticate(user=admin)
    now = timezone.now()
    _create_event("Starting Conference", now)
    future_event = _create_event("Future Conference", now + timedelta(days=1))

    with patch("django.utils.timezone.now", return_value=now):
        response = client.get("/api/events/")

    assert response.status_code == 200
    assert [event["id"] for event in response.json()] == [future_event.id]


@pytest.mark.django_db
def test_anonymous_user_cannot_list_events():
    client = APIClient()

    response = client.get("/api/events/")

    assert response.status_code == 401


@pytest.mark.django_db
def test_normal_user_can_list_events_with_jwt_access_token():
    client = APIClient()
    user = User.objects.create_user(username="jwt_event_reader")
    event = _create_event("JWT Conference", timezone.now() + timedelta(days=1))
    access_token = RefreshToken.for_user(user).access_token
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")

    response = client.get("/api/events/")

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [event.id]
