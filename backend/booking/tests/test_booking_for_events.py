from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from booking.models import Booking, Event
from booking.serializers import BookingSerializer


pytestmark = pytest.mark.django_db


@pytest.fixture
def booking_setup():
    user = User.objects.create_user(username="booking_user")
    client = APIClient()
    client.force_authenticate(user=user)
    event = Event.objects.create(
        event_name="Booking Test Event",
        event_venue="Test Venue",
        event_category="theatre",
        event_date=timezone.now() + timedelta(days=10),
        event_available_seats=500,
        event_ticket_price="100.00",
    )
    return client, user, event


def test_booking_for_event(booking_setup):
    client, user, event = booking_setup
    before = timezone.now()

    response = client.post(
        f"/api/events/{event.pk}/booking", {"tickets": 2}, format="json"
    )

    assert response.status_code == 201, response.data
    booking = Booking.objects.get()
    assert booking.user == user
    assert booking.event == event
    assert booking.tickets == 2
    assert booking.total_price == Decimal("200.00")
    assert response.data["total_price"] == "200.00"
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    assert before <= booking.booking_date <= timezone.now()
    assert response.data["tickets"] == 2
    event.refresh_from_db()
    assert event.event_available_seats == 498


@pytest.mark.parametrize(
    "price, tickets, expected",
    [("19.99", 3, "59.97"), ("0.00", 2, "0.00")],
)
def test_booking_stores_server_calculated_price(booking_setup, price, tickets, expected):
    client, _, event = booking_setup
    event.event_ticket_price = Decimal(price)
    event.save(update_fields=["event_ticket_price"])

    response = client.post(
        f"/api/events/{event.pk}/booking",
        {"tickets": tickets, "total_price": "999.99"},
        format="json",
    )

    assert response.status_code == 201, response.data
    booking = Booking.objects.get()
    assert booking.total_price == Decimal(expected)
    assert response.data["total_price"] == expected
    event.refresh_from_db()
    assert event.event_available_seats == 500 - tickets

    event.event_ticket_price = Decimal("250.00")
    event.save(update_fields=["event_ticket_price"])
    booking.refresh_from_db()
    assert booking.total_price == Decimal(expected)


@pytest.mark.parametrize("tickets", [0, -1, 1.5, "invalid", None, True, 501])
def test_invalid_ticket_count_preserves_seats(booking_setup, tickets):
    client, _, event = booking_setup

    response = client.post(
        f"/api/events/{event.pk}/booking", {"tickets": tickets}, format="json"
    )

    assert response.status_code == 400, response.data
    assert response.data
    event.refresh_from_db()
    assert event.event_available_seats == 500
    assert not Booking.objects.exists()


def test_missing_tickets_is_rejected(booking_setup):
    client, _, event = booking_setup
    response = client.post(f"/api/events/{event.pk}/booking", {}, format="json")

    assert response.status_code == 400
    assert "tickets" in response.data
    event.refresh_from_db()
    assert event.event_available_seats == 500
    assert not Booking.objects.exists()


def test_booking_all_remaining_seats(booking_setup):
    client, _, event = booking_setup
    response = client.post(
        f"/api/events/{event.pk}/booking", {"tickets": 500}, format="json"
    )

    assert response.status_code == 201, response.data
    event.refresh_from_db()
    assert event.event_available_seats == 0
    assert Booking.objects.get().tickets == 500


@pytest.mark.parametrize("started", [True, False])
def test_unavailable_event_is_rejected(booking_setup, started):
    client, _, event = booking_setup
    if started:
        event.event_date = timezone.now() - timedelta(seconds=1)
    else:
        event.event_available_seats = 0
    event.save()
    seats_before = event.event_available_seats

    response = client.post(
        f"/api/events/{event.pk}/booking", {"tickets": 1}, format="json"
    )

    assert response.status_code == 400, response.data
    assert response.data
    event.refresh_from_db()
    assert event.event_available_seats == seats_before
    assert not Booking.objects.exists()


def test_event_starting_exactly_now_is_rejected(booking_setup):
    client, _, event = booking_setup
    now = timezone.now()
    Event.objects.filter(pk=event.pk).update(event_date=now)

    with patch("booking.models.timezone.now", return_value=now):
        response = client.post(
            f"/api/events/{event.pk}/booking", {"tickets": 1}, format="json"
        )

    assert response.status_code == 400
    event.refresh_from_db()
    assert event.event_available_seats == 500
    assert not Booking.objects.exists()


def test_booking_requires_authentication(booking_setup):
    _, _, event = booking_setup
    response = APIClient().post(
        f"/api/events/{event.pk}/booking", {"tickets": 2}, format="json"
    )

    assert response.status_code == 401
    event.refresh_from_db()
    assert event.event_available_seats == 500
    assert not Booking.objects.exists()


def test_missing_event_returns_404(booking_setup):
    client, _, event = booking_setup
    response = client.post(
        f"/api/events/{event.pk + 1}/booking", {"tickets": 2}, format="json"
    )

    assert response.status_code == 404
    event.refresh_from_db()
    assert event.event_available_seats == 500
    assert not Booking.objects.exists()


def test_server_sets_booking_identity_time_and_status(booking_setup):
    client, user, event = booking_setup
    other_user = User.objects.create_user(username="other_booking_user")
    other_event = Event.objects.create(
        event_name="Other Event", event_venue="Other Venue",
        event_category="sports", event_date=event.event_date,
        event_available_seats=10, event_ticket_price="50.00",
    )
    before = timezone.now()

    response = client.post(
        f"/api/events/{event.pk}/booking",
        {"tickets": 2, "user": other_user.pk, "event": other_event.pk,
         "booking_date": "2000-01-01T00:00:00Z", "booking_status": "Cancelled"},
        format="json",
    )

    assert response.status_code == 201, response.data
    booking = Booking.objects.get()
    assert booking.user == user
    assert booking.event == event
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    assert booking.booking_date >= before
    event.refresh_from_db()
    other_event.refresh_from_db()
    assert event.event_available_seats == 498
    assert other_event.event_available_seats == 10


def test_booking_failure_rolls_back_seat_change(booking_setup):
    client, _, event = booking_setup

    with patch("booking.serializers.Booking.objects.create", side_effect=RuntimeError("test failure")):
        with pytest.raises(RuntimeError, match="test failure"):
            client.post(
                f"/api/events/{event.pk}/booking", {"tickets": 2}, format="json"
            )

    event.refresh_from_db()
    assert event.event_available_seats == 500
    assert not Booking.objects.exists()


@pytest.mark.parametrize("change", ["seats", "date"])
def test_booking_rechecks_availability_when_saving(booking_setup, change):
    _, user, event = booking_setup
    serializer = BookingSerializer(data={"tickets": 2}, context={"event": event})
    assert serializer.is_valid(), serializer.errors
    updates = {"event_available_seats": 1} if change == "seats" else {
        "event_date": timezone.now() - timedelta(seconds=1)
    }
    Event.objects.filter(pk=event.pk).update(**updates)
    seats_before = Event.objects.get(pk=event.pk).event_available_seats

    with pytest.raises(ValidationError):
        serializer.save(user=user, event=event, booking_status=Booking.BookingStatus.CONFIRM)

    event.refresh_from_db()
    assert event.event_available_seats == seats_before
    assert not Booking.objects.exists()
