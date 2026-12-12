from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient

from booking.models import Event


pytestmark = pytest.mark.django_db
SEARCH_URL = "/api/events/search"


@pytest.fixture
def authenticated_client():
    client = APIClient()
    user = User.objects.create_user(username="filter_reader")
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def event_factory():
    def create_event(**overrides):
        data = {
            "event_name": "Python Conference",
            "event_venue": "Jaipur Hall",
            "event_category": "conference",
            "event_date": timezone.now() + timedelta(days=10),
            "event_ticket_price": Decimal("150.50"),
            "event_available_seats": 100,
        }
        data.update(overrides)
        return Event.objects.create(**data)

    return create_event


@pytest.fixture
def search_events(event_factory):
    start = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
    start += timedelta(days=10)
    events = {
        "before": event_factory(
            event_name="Music Night",
            event_venue="Delhi Hall",
            event_category="concert",
            event_date=start - timedelta(microseconds=1),
            event_ticket_price=Decimal("99.99"),
        ),
        "start": event_factory(
            event_name="Python Conference",
            event_date=start,
            event_ticket_price=Decimal("100.00"),
        ),
        "end": event_factory(
            event_name="Python Workshop",
            event_date=start + timedelta(days=3) - timedelta(microseconds=1),
            event_ticket_price=Decimal("200.00"),
        ),
        "after": event_factory(
            event_name="Sports Meet",
            event_venue="Mumbai Hall",
            event_category="sports",
            event_date=start + timedelta(days=3),
            event_ticket_price=Decimal("200.01"),
        ),
    }
    return start, events


@pytest.mark.parametrize(
    "params, expected_keys",
    [
        pytest.param({"min_price": "100.00"}, ["start", "end", "after"], id="minimum"),
        pytest.param({"max_price": "200.00"}, ["before", "start", "end"], id="maximum"),
        pytest.param(
            {"min_price": "100.00", "max_price": "200.00"},
            ["start", "end"],
            id="inclusive-range",
        ),
        pytest.param(
            {"min_price": "100.00", "max_price": "100.00"},
            ["start"],
            id="equal-bounds",
        ),
        pytest.param({"min_price": "200.01"}, ["after"], id="decimal-minimum"),
        pytest.param({"max_price": "99.99"}, ["before"], id="decimal-maximum"),
        pytest.param(
            {"min_price": "200.00", "max_price": "100.00"},
            [],
            id="reversed-range",
        ),
    ],
)
def test_search_price_bounds(authenticated_client, search_events, params, expected_keys):
    _, events = search_events

    response = authenticated_client.get(SEARCH_URL, params)

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [
        events[key].id for key in expected_keys
    ]


@pytest.mark.parametrize(
    "offsets, expected_keys",
    [
        pytest.param({"start_date": 0}, ["start", "end", "after"], id="start-only"),
        pytest.param({"end_date": 2}, ["before", "start", "end"], id="end-only"),
        pytest.param(
            {"start_date": 0, "end_date": 2}, ["start", "end"], id="inclusive-range"
        ),
        pytest.param({"start_date": 0, "end_date": 0}, ["start"], id="single-day"),
        pytest.param({"start_date": 2, "end_date": 0}, [], id="reversed-range"),
    ],
)
def test_search_date_bounds(authenticated_client, search_events, offsets, expected_keys):
    start, events = search_events
    params = {
        field: (start + timedelta(days=offset)).date().isoformat()
        for field, offset in offsets.items()
    }

    response = authenticated_client.get(SEARCH_URL, params)

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [
        events[key].id for key in expected_keys
    ]


@pytest.mark.parametrize(
    "params",
    [
        pytest.param({"name": "pYtHoN"}, id="partial-name-ignore-case"),
        pytest.param({"venue": "jAiPuR"}, id="partial-venue-ignore-case"),
        pytest.param({"category": "conference"}, id="exact-category"),
    ],
)
def test_search_returns_all_matching_events(authenticated_client, search_events, params):
    _, events = search_events

    response = authenticated_client.get(SEARCH_URL, params)

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [
        events["start"].id, events["end"].id
    ]


def test_search_combines_every_filter(authenticated_client, event_factory):
    start = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
    start += timedelta(days=10)
    event_date = start + timedelta(days=1, hours=12)
    first = event_factory(event_date=event_date)
    second = event_factory(
        event_name="Python Summit",
        event_date=event_date + timedelta(hours=1),
        event_ticket_price=Decimal("160.00"),
    )
    # Each decoy violates exactly one filter, so silently ignoring any bound fails.
    decoys = [
        {"event_name": "Django Conference"},
        {"event_venue": "Delhi Hall"},
        {"event_category": "theatre"},
        {"event_ticket_price": Decimal("99.99")},
        {"event_ticket_price": Decimal("200.01")},
        {"event_date": start - timedelta(hours=1)},
        {"event_date": start + timedelta(days=3)},
    ]
    for overrides in decoys:
        event_factory(**{"event_date": event_date, **overrides})
    params = {
        "name": "python",
        "venue": "jaipur",
        "category": "conference",
        "min_price": "100.00",
        "max_price": "200.00",
        "start_date": start.date().isoformat(),
        "end_date": (start + timedelta(days=2)).date().isoformat(),
    }

    response = authenticated_client.get(SEARCH_URL, params)

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [first.id, second.id]


def test_search_combined_filters_require_all_matches(authenticated_client, search_events):
    response = authenticated_client.get(SEARCH_URL, {"name": "python", "venue": "delhi"})

    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.parametrize(
    "field, value",
    [
        pytest.param("min_price", "not-a-number", id="invalid-minimum"),
        pytest.param("max_price", "not-a-number", id="invalid-maximum"),
        pytest.param("min_price", "NaN", id="nonfinite-minimum"),
        pytest.param("max_price", "Infinity", id="nonfinite-maximum"),
        pytest.param("start_date", "not-a-date", id="invalid-start"),
        pytest.param("end_date", "not-a-date", id="invalid-end"),
        pytest.param("start_date", "2030-02-30", id="impossible-start-date"),
        pytest.param("end_date", "2030-13-01", id="impossible-end-date"),
        pytest.param("category", "invalid-category", id="invalid-category"),
    ],
)
def test_search_rejects_invalid_parameters(authenticated_client, field, value):
    response = authenticated_client.get(SEARCH_URL, {field: value})

    assert response.status_code == 400
    assert field in response.data


def test_search_without_filters_returns_events_in_date_order(authenticated_client, search_events):
    _, events = search_events

    response = authenticated_client.get(SEARCH_URL)

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [event.id for event in events.values()]


def test_search_with_no_matches_returns_empty_list(authenticated_client, search_events):
    response = authenticated_client.get(SEARCH_URL, {"name": "no matching event"})

    assert response.status_code == 200
    assert response.json() == []


def test_search_price_range_includes_free_events(authenticated_client, event_factory):
    free = event_factory(event_name="Free Meetup", event_ticket_price=Decimal("0.00"))
    event_factory(event_name="Paid Meetup", event_ticket_price=Decimal("0.01"))

    response = authenticated_client.get(SEARCH_URL, {"min_price": "0.00", "max_price": "0.00"})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [free.id]


def test_anonymous_user_cannot_search_events():
    response = APIClient().get(SEARCH_URL, {"name": "python"})

    assert response.status_code == 401


def test_admin_can_search_events(event_factory):
    client = APIClient()
    admin = User.objects.create_user(username="filter_admin", is_staff=True)
    client.force_authenticate(user=admin)
    event = event_factory()

    response = client.get(SEARCH_URL, {"category": "conference"})

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [event.id]
