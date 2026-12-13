from django.contrib.auth.models import User
from rest_framework.test import APIClient
from booking.models import Event
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone

import pytest


@pytest.mark.django_db
def test_update_events_only_admin():
    client = APIClient()

    admin_data = {
        "username":"admin",
        "email":"admin@example.com",
        "password":"ExamplePassword123",
        "is_staff":True
    }

    user = User.objects.create_user(**admin_data)
    client.force_authenticate(user=user)
    event1 = Event.objects.create(
    event_name="A Gala Day",
    event_venue="Sri Ganganagar",
    event_category="theatre",
    event_date=timezone.now() + timedelta(days=10),
    event_ticket_price=Decimal("1000.00"),
    event_available_seats=500
)
    original_code = event1.event_code

    updated_data = {
            "event_name":"Gala Night",
            "event_venue":"Islamabad,Pakistan",
            "event_category":"theatre",
            "event_date":timezone.now() + timedelta(days=10),
            "event_ticket_price":Decimal("1000.00"),
            "event_available_seats":800

    }




    response = client.put(
        f"/api/events/{event1.pk}",
        updated_data,
        format='json'

    )
    assert response.status_code == 200
    event1.refresh_from_db()
    assert event1.event_name == updated_data['event_name']
    assert event1.event_venue == updated_data['event_venue']
    assert event1.event_category == updated_data['event_category']
    assert event1.event_date == updated_data['event_date']
    assert event1.event_ticket_price == updated_data['event_ticket_price']
    assert event1.event_available_seats == updated_data['event_available_seats']
    assert event1.event_code == original_code
    assert response.data['id'] == event1.pk
    assert Event.objects.count() == 1


@pytest.fixture
def event_for_update(db):
    return Event.objects.create(
        event_name="Original Conference",
        event_venue="Original Venue",
        event_category="conference",
        event_date=timezone.now() + timedelta(days=10),
        event_ticket_price=Decimal("500.00"),
        event_available_seats=100,
    )


@pytest.fixture
def update_payload():
    return {
        "event_name": "Updated Conference",
        "event_venue": "Updated Venue",
        "event_category": "theatre",
        "event_date": (timezone.now() + timedelta(days=20)).isoformat(),
        "event_ticket_price": "750.50",
        "event_available_seats": 200,
    }


@pytest.fixture
def update_admin_client(db):
    client = APIClient()
    admin = User.objects.create_user(username="update_admin", is_staff=True)
    client.force_authenticate(user=admin)
    return client


@pytest.mark.django_db
@pytest.mark.parametrize("supplied_code", ["another-event", "this-event", "unused"])
def test_update_checks_duplicate_codes_without_changing_the_event_code(
    update_admin_client, event_for_update, update_payload, supplied_code
):
    another_event = Event.objects.create(**update_payload)
    codes = {
        "another-event": another_event.event_code,
        "this-event": event_for_update.event_code,
        "unused": "CLIENT-DRAFT-CODE",
    }
    original = Event.objects.values().get(pk=event_for_update.pk)
    other_original = Event.objects.values().get(pk=another_event.pk)

    response = update_admin_client.put(
        f"/api/events/{event_for_update.pk}",
        {**update_payload, "event_code": codes[supplied_code]},
        format="json",
    )

    if supplied_code == "another-event":
        assert response.status_code == 400
        assert response.data["event_code"] == ["An event with this code already exists."]
        assert Event.objects.values().get(pk=event_for_update.pk) == original
    else:
        assert response.status_code == 200
        event_for_update.refresh_from_db()
        assert event_for_update.event_name == update_payload["event_name"]
        assert event_for_update.event_code == original["event_code"]
    assert Event.objects.values().get(pk=another_event.pk) == other_original
    assert Event.objects.count() == 2


@pytest.mark.django_db
@pytest.mark.parametrize("authenticated, expected_status", [(True, 403), (False, 401)])
def test_unauthorized_update_preserves_event(event_for_update, update_payload,
                                           authenticated, expected_status):
    client = APIClient()
    if authenticated:
        user = User.objects.create_user(username="normal_editor")
        client.force_authenticate(user=user)
    original = Event.objects.values().get(pk=event_for_update.pk)

    response = client.put(
        f"/api/events/{event_for_update.pk}", update_payload, format="json"
    )

    assert response.status_code == expected_status
    assert Event.objects.values().get(pk=event_for_update.pk) == original
    assert Event.objects.count() == 1


@pytest.mark.django_db
@pytest.mark.parametrize(
    "field, invalid_value",
    [
        ("event_ticket_price", "-1.00"),
        ("event_available_seats", -1),
        ("event_date", "2000-01-01T00:00:00Z"),
        ("event_category", "invalid-category"),
    ],
)
def test_invalid_update_preserves_event(update_admin_client, event_for_update,
                                       update_payload, field, invalid_value):
    original = Event.objects.values().get(pk=event_for_update.pk)
    update_payload[field] = invalid_value

    response = update_admin_client.put(
        f"/api/events/{event_for_update.pk}", update_payload, format="json"
    )

    assert response.status_code == 400
    assert field in response.data
    assert Event.objects.values().get(pk=event_for_update.pk) == original
    assert Event.objects.count() == 1


@pytest.mark.django_db
def test_incomplete_put_preserves_event(update_admin_client, event_for_update):
    original = Event.objects.values().get(pk=event_for_update.pk)

    response = update_admin_client.put(
        f"/api/events/{event_for_update.pk}",
        {"event_name": "Incomplete Update"},
        format="json",
    )

    assert response.status_code == 400
    assert "event_venue" in response.data
    assert Event.objects.values().get(pk=event_for_update.pk) == original


@pytest.mark.django_db
def test_update_missing_event_returns_404(update_admin_client, event_for_update,
                                          update_payload):
    original = Event.objects.values().get(pk=event_for_update.pk)

    response = update_admin_client.put(
        f"/api/events/{event_for_update.pk + 1}", update_payload, format="json"
    )

    assert response.status_code == 404
    assert Event.objects.values().get(pk=event_for_update.pk) == original
    assert Event.objects.count() == 1


@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post"])
def test_detail_route_rejects_collection_methods(update_admin_client, event_for_update,
                                                 update_payload, method):
    original = Event.objects.values().get(pk=event_for_update.pk)
    request = getattr(update_admin_client, method)

    response = request(
        f"/api/events/{event_for_update.pk}", update_payload, format="json"
    )

    assert response.status_code == 405
    assert Event.objects.values().get(pk=event_for_update.pk) == original
    assert Event.objects.count() == 1


@pytest.mark.django_db
def test_put_requires_event_id(update_admin_client, event_for_update, update_payload):
    original = Event.objects.values().get(pk=event_for_update.pk)

    response = update_admin_client.put("/api/events", update_payload, format="json")

    assert response.status_code == 405
    assert Event.objects.values().get(pk=event_for_update.pk) == original
