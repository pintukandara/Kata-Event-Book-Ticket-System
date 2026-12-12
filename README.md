# Online Event Book Ticketing System

### This is Online Book ticketing system Where Admin can host different kind of events such as concert, conference, sports,theatre

## Current implementation

Registration, JWT login, admin event creation, upcoming-event listing, and
event search are implemented. Event updates/deletion, ticket booking,
cancellation, and the React frontend are still pending.

## Backend setup

Run from the repository root using Python 3.14:

```bash
python -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
cd backend
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

SQLite is configured in `backend/config/settings.py`. The current settings do not
require environment variables. The superuser command creates an administrator
with `is_staff=True` for testing event creation.

## Admin event creation

`POST /api/events/` requires JWT bearer authentication and a user with
`is_staff=True`. Obtain an access token from `POST /api/auth/login/` using
`username` and `password`, then send `Authorization: Bearer <access-token>`.
Public registration is available at `POST /api/auth/register/`.

Example event request (replace the example date with a future date):

```json
{
  "event_name": "A Gala Day",
  "event_venue": "Sri Ganganagar",
  "event_category": "theatre",
  "event_date": "2030-01-15T18:00:00+05:30",
  "event_available_seats": 500,
  "event_ticket_price": "1000.00"
}
```

Categories are `concert`, `conference`, `sports`, and `theatre`. The event date
must be in the future. Ticket prices use a decimal field with two decimal places;
available seats are nonnegative whole numbers. A successful request returns 201
with the saved event, its ID, and a generated unique `EVT-` code. `id` and
`event_code` are read-only fields. Invalid requests return 400 with field errors
and do not create an event. Non-admin users receive 403; unauthenticated users
receive 401 under the current JWT authentication settings.

The implemented route currently includes a trailing slash. Aligning it with the
slash-free path in the working assessment plan remains a follow-up.

## Upcoming event listing

`GET /api/events/` requires JWT bearer authentication. Both normal users and
admins can read the list; POST on the same route remains admin-only.

The response is a JSON array of events whose start time is strictly after the
server's current time, sorted by `event_date` ascending. Past events and events
starting exactly now are excluded. If none are upcoming, the response is `[]`.
Unauthenticated requests receive 401.

## Event search

`GET /api/events/search` requires authentication for normal users and admins.
It returns a JSON array ordered by event date. Search covers all stored events;
use date filters to limit the result dates.

| Query parameter | Behavior |
|---|---|
| `name` | Case-insensitive substring of the event name |
| `venue` | Case-insensitive substring of the venue |
| `category` | Exact value: `concert`, `conference`, `sports`, or `theatre` |
| `min_price` | Inclusive minimum decimal ticket price |
| `max_price` | Inclusive maximum decimal ticket price |
| `start_date` | Inclusive first calendar date, `YYYY-MM-DD` |
| `end_date` | Inclusive last calendar date, `YYYY-MM-DD` |

Date comparisons use the configured Django timezone, currently UTC. The whole
end date is included, through its last instant. Bounds may be supplied separately
or together. All supplied filters must match (AND). Equal price bounds allow an
exact price, including `0.00` for free events. Reversed date or price ranges and
unmatched searches return `200` with `[]`. Malformed numbers, nonfinite prices,
invalid dates, and unsupported categories return `400` with parameter errors.
Unauthenticated requests return `401`. Omitting filters returns all stored events.

Example (choose dates relevant to the stored events):

```text
/api/events/search?name=python&venue=jaipur&category=conference&min_price=100.00&max_price=200.00&start_date=2030-01-01&end_date=2030-01-31
```

## Verification

Run from `backend`:

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python -m pytest -v
python -m pytest --cov=accounts --cov=booking --cov-report=term-missing --junitxml=../reports/pytest-booking.xml
```

At the last GREEN checkpoint, all 58 backend tests passed. Django system checks and migration consistency
checks pass. The verified JUnit report is
[reports/pytest-booking.xml](reports/pytest-booking.xml). Statement coverage is
99% across the measured accounts and booking files, including tests and migrations;
this does not establish complete behavior coverage.

There are 34 search cases, including 31 added to cover price/date bounds and
boundaries, partial case-insensitive matching, category matching, combined
filters, malformed parameters, no matches, free events, ordering, and access
permissions. Each combined-filter decoy violates exactly one condition, checking
that every supplied filter is applied. The cases passed the existing filtering
implementation immediately and are recorded as coverage improvements.

Eight event creation cases verify successful creation, permissions, invalid
payloads, negative prices/seats, past dates, and invalid categories, with no
events saved on rejection. Six listing cases verify normal-user and admin
access, future-only results in date order, empty results, start-time exclusion,
anonymous denial, and authentication with a real JWT access token.

Existing registration parameter tests still need review: their payload assignments
do not isolate each intended field. Duplicate event codes and additional
boundary validation also need dedicated tests.

## Event update: current RED step

The latest complete run has 58 passing tests and one intentional failure:
`test_update_events_only_admin` sends a complete authenticated admin PUT to
`/api/events/<id>` and expects 200. It currently receives 404 because the event
detail route and update handler have not been implemented. This is the RED
step, not a completed update feature. The test also specifies reloading the
saved event and checking its new name without creating another event.

The current result is [reports/pytest-update-events-red.xml](reports/pytest-update-events-red.xml).
The previous GREEN report remains available above. Next implement the admin-only
update endpoint and validate permissions, invalid inputs, and missing events.

## My AI Usage

Codex reviewed the developer-written update test, explained missing imports,
the event-specific PUT URL, request payloads, and `refresh_from_db()`, replaced
test credentials with fictional examples, and confirmed the intended 404 RED
failure. The full run preserved all 58 existing passing tests.

Codex reviewed the developer-written event filters and original assessment,
added 31 search test cases, ran the full suite, and documented query parameters
and verified range semantics. No filtering logic changes were needed; the new
cases passed on their first run.

Codex implemented authenticated upcoming-event listing, serialization of the
event list, and permissions by HTTP method. Six listing cases were run before
the implementation fix: five failed and anonymous denial passed. The tests
then passed after the fix, with genuine RED and GREEN commits.

Codex explained test isolation, event codes and categories, Django URL composition,
DRF ModelSerializer behavior, and response headers versus response bodies. Codex
also corrected the event URL configuration, reviewed this booking change, added
an invalid-payload regression test, fixed `serializer.error` to `serializer.errors`,
and ran tests and migration checks while preparing the Git commits and push.
Codex later corrected shared APIClient state in the permission tests and
replaced a lookup for a forbidden event with assertions that no event exists.
Codex added parametrized tests for past dates, negative seats, and invalid
categories. These covered existing validation and passed on their first run;
no RED step was invented for the coverage improvement.
The regression test was run and failed with AttributeError before the one-word
fix was applied; that RED commit is followed by the GREEN fix.

Existing commit `f0351ff` records ChatGPT assistance with pytest parametrization
and database assertions. Full session exports are pending as recorded in
[prompts/INDEX.md](prompts/INDEX.md). This index does not replace complete histories.
The developer reflection on AI usage is pending their own input.
