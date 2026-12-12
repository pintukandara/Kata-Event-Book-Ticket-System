# Online Event Book Ticketing System

### This is Online Book ticketing system Where Admin can host different kind of events such as concert, conference, sports,theatre

## Current implementation

Registration, JWT login, admin event creation, and upcoming-event listing are
implemented. Search, event updates/deletion, ticket booking, cancellation, and
the React frontend are still pending.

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

## Verification

Run from `backend`:

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python -m pytest -v
python -m pytest --cov=accounts --cov=booking --cov-report=term-missing --junitxml=../reports/pytest-booking.xml
```

For this booking change, a separate copy of the exact staged source passed all
20 tests. Django system checks and migration consistency checks also passed
for the listing changes. The JUnit result is
[reports/pytest-booking.xml](reports/pytest-booking.xml). Coverage was 98% across
the measured accounts and booking files, including tests and migrations; this
does not establish complete behavior coverage. The eight event creation cases verify
successful admin creation, rejection of an empty payload, normal-user denial
(403), anonymous-user denial (401), negative ticket prices, past dates, negative
seats, and invalid categories. Invalid-field tests check HTTP 400, the relevant
error field, and an unchanged event count. Each test creates its own APIClient
to prevent authentication state carrying between tests. Duplicate event codes
and additional boundary validation still need dedicated tests.

Six listing cases verify normal-user and admin access, future-only results
in date order, empty results, exclusion of events starting exactly now,
anonymous denial, and authentication with a real JWT access token.

The developer workspace also passed 24 tests, including four additional login
cases that are outside this booking commit. Existing registration parameter tests
still need review: their payload assignments do not isolate each intended field.

## My AI Usage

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
