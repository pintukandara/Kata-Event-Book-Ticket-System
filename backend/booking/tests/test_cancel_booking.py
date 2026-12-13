from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient

from booking.models import Booking, Event


pytestmark = pytest.mark.django_db


@pytest.fixture
def booked_event():
    owner = User.objects.create_user(username="cancellation_owner")
    client = APIClient()
    client.force_authenticate(user=owner)
    event = Event.objects.create(
        event_name="Music Festival",
        event_venue="Test Venue",
        event_category=Event.Category.CONCERT,
        event_date=timezone.now() + timedelta(days=1),
        event_available_seats=10,
        event_ticket_price=Decimal("50.00"),
    )
    response = client.post(f"/api/events/{event.pk}/book", {"tickets": 2}, format="json")
    assert response.status_code == 201
    booking = Booking.objects.get(pk=response.json()["id"])
    event.refresh_from_db()
    assert event.event_available_seats == 8
    return client, booking, event


def test_owner_can_cancel_before_event_starts(booked_event):
    client, booking, event = booked_event
    before = Booking.objects.values().get(pk=booking.pk)

    response = client.post(f"/api/bookings/{booking.pk}/cancel")

    assert response.status_code == 200
    assert response.json()["id"] == booking.pk
    assert response.json()["booking_status"] == Booking.BookingStatus.CANCELLED
    assert Booking.objects.values().get(pk=booking.pk) == {
        **before, "booking_status": Booking.BookingStatus.CANCELLED,
    }
    event.refresh_from_db()
    assert event.event_available_seats == 10


def test_repeat_cancellation_does_not_restore_seats_again(booked_event):
    client, booking, event = booked_event
    url = f"/api/bookings/{booking.pk}/cancel"
    assert client.post(url).status_code == 200

    response = client.post(url)

    assert response.status_code == 400
    assert "detail" in response.json()
    booking.refresh_from_db()
    event.refresh_from_db()
    assert booking.booking_status == Booking.BookingStatus.CANCELLED
    assert event.event_available_seats == 10


@pytest.mark.parametrize("is_staff", [False, True])
def test_other_users_cannot_cancel(booked_event, is_staff):
    _, booking, event = booked_event
    other = User.objects.create_user(username="other_cancellation_user", is_staff=is_staff)
    client = APIClient()
    client.force_authenticate(user=other)

    response = client.post(f"/api/bookings/{booking.pk}/cancel")

    assert response.status_code == 404
    assert "detail" in response.json()
    booking.refresh_from_db()
    event.refresh_from_db()
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    assert event.event_available_seats == 8


def test_anonymous_user_cannot_cancel(booked_event):
    _, booking, event = booked_event

    response = APIClient().post(f"/api/bookings/{booking.pk}/cancel")

    assert response.status_code == 401
    booking.refresh_from_db()
    event.refresh_from_db()
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    assert event.event_available_seats == 8


def test_cancelling_a_missing_booking_returns_404(booked_event):
    client, booking, event = booked_event

    response = client.post(f"/api/bookings/{booking.pk + 1}/cancel")

    assert response.status_code == 404
    assert "detail" in response.json()
    booking.refresh_from_db()
    event.refresh_from_db()
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    assert event.event_available_seats == 8


@pytest.mark.parametrize("seconds_ago", [0, 1], ids=["starts-now", "already-started"])
def test_cancellation_at_or_after_start_preserves_booking_and_seats(
    booked_event, monkeypatch, seconds_ago,
):
    client, booking, event = booked_event
    now = timezone.now()
    event.event_date = now - timedelta(seconds=seconds_ago)
    event.save(update_fields=["event_date"])
    monkeypatch.setattr(timezone, "now", lambda: now)

    response = client.post(f"/api/bookings/{booking.pk}/cancel")

    assert response.status_code == 400
    assert "detail" in response.json()
    booking.refresh_from_db()
    event.refresh_from_db()
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    assert event.event_available_seats == 8


def test_cancellation_of_a_deleted_event_preserves_booking_history(booked_event):
    client, booking, event = booked_event
    event.delete()
    before = Booking.objects.values().get(pk=booking.pk)

    response = client.post(f"/api/bookings/{booking.pk}/cancel")

    assert response.status_code == 400
    assert "detail" in response.json()
    assert Booking.objects.values().get(pk=booking.pk) == before
