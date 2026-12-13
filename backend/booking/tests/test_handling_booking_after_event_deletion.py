from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient

from booking.models import Booking, Event
from booking.serializers import BookingSerializer

@pytest.mark.django_db
def test_deleting_event_preserves_booking():

    client = APIClient()
    user = User.objects.create_user(username="booking_history_user")
    admin = User.objects.create_user(username="booking_history_admin", is_staff=True)
    event = Event.objects.create(
        event_name="Music Festival",
        event_venue="Jaipur",
        event_category="concert",
        event_date=timezone.now() + timedelta(days=10),
        event_available_seats=100,
        event_ticket_price=Decimal("500.00"),
    )

    client.force_authenticate(user=user)
    booking_response = client.post(
        f"/api/events/{event.pk}/booking", {"tickets": 2}, format="json"
    )
    assert booking_response.status_code == 201, booking_response.data
    booking = Booking.objects.get(pk=booking_response.data["id"])
    assert booking.user == user
    assert booking.event == event
    assert booking.tickets == 2
    assert booking.total_price == Decimal("1000.00")
    assert booking.booking_status == Booking.BookingStatus.CONFIRM
    event.refresh_from_db()
    assert event.event_available_seats == 98
    booking_id = booking.pk
    before = Booking.objects.values().get(pk=booking_id)

    client.force_authenticate(user=admin)
    deletion_response = client.delete(f"/api/events/{event.pk}")

    assert deletion_response.status_code == 204
    assert deletion_response.content == b""
    assert not Event.objects.filter(pk=event.pk).exists()
    assert Booking.objects.filter(pk=booking_id).exists()
    booking.refresh_from_db()
    assert booking.event is None
    assert Booking.objects.values().get(pk=booking_id) == {**before, "event_id": None}
    assert BookingSerializer(booking).data["event"] is None
