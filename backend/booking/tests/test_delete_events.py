from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient

from booking.models import Event


pytestmark = pytest.mark.django_db


@pytest.fixture
def deletion_events():
    events = []
    for name in ("Event To Delete", "Event To Keep"):
        events.append(Event.objects.create(
            event_name=name,
            event_venue="Test Venue",
            event_category="conference",
            event_date=timezone.now() + timedelta(days=10),
            event_ticket_price=Decimal("500.00"),
            event_available_seats=100,
        ))
    return events


@pytest.fixture
def deletion_admin_client():
    client = APIClient()
    admin = User.objects.create_user(username="deletion_admin", is_staff=True)
    client.force_authenticate(user=admin)
    return client


def test_admin_can_delete_only_the_requested_event(deletion_admin_client, deletion_events):
    target, other = deletion_events
    other_before = Event.objects.values().get(pk=other.pk)

    response = deletion_admin_client.delete(f"/api/events/{target.pk}")

    assert response.status_code == 204
    assert response.content == b""
    assert not Event.objects.filter(pk=target.pk).exists()
    assert Event.objects.values().get(pk=other.pk) == other_before
    assert Event.objects.count() == 1


@pytest.mark.parametrize(
    "authenticated, expected_status",
    [
        pytest.param(True, 403, id="normal-user"),
        pytest.param(False, 401, id="anonymous"),
    ],
)
def test_unauthorized_deletion_preserves_events(deletion_events,
                                               authenticated, expected_status):
    client = APIClient()
    if authenticated:
        user = User.objects.create_user(username="normal_deletion_user")
        client.force_authenticate(user=user)
    target, _ = deletion_events
    before = list(Event.objects.order_by("pk").values())

    response = client.delete(f"/api/events/{target.pk}")

    assert response.status_code == expected_status
    assert list(Event.objects.order_by("pk").values()) == before


def test_deleting_missing_event_returns_404(deletion_admin_client, deletion_events):
    missing_id = max(event.pk for event in deletion_events) + 1
    before = list(Event.objects.order_by("pk").values())

    response = deletion_admin_client.delete(f"/api/events/{missing_id}")

    assert response.status_code == 404
    assert list(Event.objects.order_by("pk").values()) == before


def test_deleting_event_again_returns_404(deletion_admin_client, deletion_events):
    target, _ = deletion_events
    first_response = deletion_admin_client.delete(f"/api/events/{target.pk}")
    assert first_response.status_code == 204
    after_first_delete = list(Event.objects.order_by("pk").values())

    response = deletion_admin_client.delete(f"/api/events/{target.pk}")

    assert response.status_code == 404
    assert not Event.objects.filter(pk=target.pk).exists()
    assert list(Event.objects.order_by("pk").values()) == after_first_delete


def test_delete_requires_event_id(deletion_admin_client, deletion_events):
    before = list(Event.objects.order_by("pk").values())

    response = deletion_admin_client.delete("/api/events/")

    assert response.status_code == 405
    assert list(Event.objects.order_by("pk").values()) == before
