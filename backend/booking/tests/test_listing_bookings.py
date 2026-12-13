from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient

from booking.models import Booking, Event


@pytest.mark.django_db
def test_my_bookings_lists_only_the_authenticated_users_bookings():
    alice = User.objects.create_user(username="alice")
    bob = User.objects.create_user(username="bob")
    event = Event.objects.create(
        event_name="Music Festival",
        event_venue="Test Venue",
        event_category=Event.Category.CONCERT,
        event_date=timezone.now() + timedelta(days=10),
        event_available_seats=100,
        event_ticket_price=Decimal("50.00"),
    )
    alice_booking = Booking.objects.create(
        user=alice,
        event=event,
        tickets=2,
        total_price=Decimal("100.00"),
        booking_status=Booking.BookingStatus.CONFIRM,
    )
    Booking.objects.create(
        user=bob,
        event=event,
        tickets=1,
        total_price=Decimal("50.00"),
        booking_status=Booking.BookingStatus.CONFIRM,
    )

    client = APIClient()
    client.force_authenticate(user=alice)
    response = client.get("/api/bookings/me")

    assert response.status_code == 200
    (booking,) = response.json()
    assert booking["id"] == alice_booking.pk
    assert booking["tickets"] == 2
    assert booking["total_price"] == "100.00"
    assert booking["booking_status"] == Booking.BookingStatus.CONFIRM
    assert booking["event"] == {
        "id": event.pk,
        "event_name": "Music Festival",
        "event_date": event.event_date.isoformat().replace("+00:00", "Z"),
    }


@pytest.mark.django_db
def test_my_bookings_includes_deleted_events_and_orders_newest_first():
    user = User.objects.create_user(username="booking_owner")
    now = timezone.now()
    newer = Booking.objects.create(
        user=user,
        tickets=1,
        total_price=Decimal("50.00"),
        booking_date=now,
        booking_status=Booking.BookingStatus.CONFIRM,
    )
    older = Booking.objects.create(
        user=user,
        tickets=1,
        total_price=Decimal("50.00"),
        booking_date=now - timedelta(days=1),
        booking_status=Booking.BookingStatus.CANCELLED,
    )

    client = APIClient()
    client.force_authenticate(user=user)
    response = client.get("/api/bookings/me")

    assert response.status_code == 200
    bookings = response.json()
    assert [booking["id"] for booking in bookings] == [newer.pk, older.pk]
    assert all(booking["event"] is None for booking in bookings)
    assert bookings[1]["booking_status"] == Booking.BookingStatus.CANCELLED


@pytest.mark.django_db
def test_my_bookings_returns_an_empty_list_for_a_user_without_bookings():
    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username="no_bookings"))

    response = client.get("/api/bookings/me")

    assert response.status_code == 200
    assert response.json() == []


def test_my_bookings_requires_authentication():
    response = APIClient().get("/api/bookings/me")

    assert response.status_code == 401
