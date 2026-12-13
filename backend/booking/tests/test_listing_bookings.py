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
    assert [booking["id"] for booking in response.json()] == [alice_booking.pk]
