# Online Event Book Ticketing System

### This is Online Book ticketing system Where Admin can host different kind of events such as concert, conference, sports,theatre

## Current implementation

The React frontend supports account creation, sign-in, upcoming event browsing,
search and filters, ticket booking, and a separate **My Bookings** page with
cancellation. Staff can create, edit, and delete events and increase seat
availability. Django protects the event and booking endpoints and enforces staff
permissions for event management.

## Backend setup

Run from the repository root using Python 3.14:

```bash
python -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
cd backend
```

Create `backend/.env` and set `SECRET_KEY` to a unique random value. Django reads
this file on startup. A `SECRET_KEY` set in the process environment takes
precedence. Then run from `backend`:

```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

SQLite is configured in `backend/config/settings.py`. The superuser command
creates an administrator with `is_staff=True` for testing event creation.

## Frontend setup

Start Django at `http://127.0.0.1:8000` using the backend setup above. Then run
these commands from the repository root with Node.js 22.22.2 or newer on the
Node 22 release line:

```bash
cd frontend
npm ci
npm run dev
```

Open the URL that Vite prints, usually `http://localhost:5173`. Choose
**Create account** to register with a username, email, and password, or choose
**Sign in** if you already have an account. Successful registration returns
you to sign-in with your username filled in. Vite forwards `/api` requests
to Django. The frontend keeps the access token in memory until sign-out or
a page reload.

From `frontend`, run `npm test` for the frontend tests, `npm run lint` to check the
source, and `npm run build` to create the production bundle in `dist/`.
Host the production frontend and `/api` on the same origin when serving the bundle.

## Admin event creation

Sign in with a staff account and choose **Create event** on the upcoming-events
page. Enter the name, venue, category, local start date and time, ticket price,
and available seats. On save, the app reloads the event list. Login returns
`is_staff` from the Django account alongside `access` and `refresh`. The
frontend uses it to show the create button. Django checks staff permission on
`POST /api/events`.

`POST /api/events` requires JWT bearer authentication and a user with
`is_staff=True`. Obtain an access token from `POST /api/auth/login` using
`username` and `password`, then send `Authorization: Bearer <access-token>`.
Public registration is available at `POST /api/auth/register`.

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

Use the assessment API paths without a trailing slash.

## Upcoming event listing

`GET /api/events` requires JWT bearer authentication. Both normal users and
admins can read the list; POST on the same route remains admin-only.

The response is a JSON array of events whose start time is strictly after the
server's current time, sorted by `event_date` ascending. Past events and events
starting exactly now are excluded. If none are upcoming, the response is `[]`.
Unauthenticated requests receive 401.

After sign-in the frontend requests this list with the JWT and displays each
upcoming event's category, venue, local start time, ticket price, and availability.
Free events and sold-out events are labeled. The dashboard shows an empty state
when there are no events and offers Retry when a request fails. An expired session
returns the user to the sign-in form.

Staff users also see **Edit**, **Add seats**, and **Delete** on each event card.
Edit opens a prefilled form. Add seats increments availability and displays the
count returned by Django. Delete asks for confirmation and removes the card
after Django confirms the deletion.

## Event search

Use the event name field for a quick search. Expand **More filters** to search
by venue, category, date range, or price range. **Clear filters** restores the
upcoming-events list. Search results can include past events, with booking
unavailable once the event starts.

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

## Ticket booking

Signed-in regular users can choose **Book** on an event card, enter a whole
number of tickets, and confirm. The button is disabled for sold-out or started
events. After confirmation the event list refreshes its seat count and links
to **My Bookings**, where the reservation details are displayed.

`POST /api/events/<id>/book` requires authentication. Send `{"tickets": 2}`.
Success returns 201 with `id`, `tickets`, `user`, `event`,
`booking_date`, `booking_status`, and `total_price`. User and event are database IDs. The server
sets the user from authentication, the event from the URL, the current booking
time, and the existing model's confirmed status value, `Confirm`. Submitted values
for these read-only fields are ignored.

Tickets must be whole numbers of at least one and cannot exceed remaining seats.
Invalid counts, sold-out events, and events starting at or before the current time
return 400 with errors. Anonymous requests return 401; missing events return 404.
Rejected requests leave bookings and seats unchanged.

Seat subtraction uses a conditional database update with an `F()` expression,
checking the current seat count and event time in the same statement. That update
and booking creation share an atomic transaction, so a failed booking insert rolls
back the seat change. This avoids relying on SQLite's unsupported row locking.
Tests cover availability changing between validation and saving; no threaded
concurrency or database lock-retry behavior is claimed.

The server stores `total_price = tickets * event_ticket_price` using decimal
arithmetic and ignores client-supplied totals. Later event price changes do not
change existing booking totals. Migration `0007_booking_total_price` adds this
field; run `python manage.py migrate` on other checkouts. Its default of zero
applies to any older bookings and cannot reconstruct their original prices.

Bookings survive event deletion through the nullable event relationship added
by migration `0008_alter_booking_event`. My Bookings displays **Event deleted**
for these records. The stored user, ticket count, total price, booking date,
and status remain available. This is an agreed project policy.

The integration test passed on its first run after the developer changed the
relationship; it is a coverage improvement, with no fabricated RED phase. The DELETE handler was restored after Git
history showed that booking commit a48b3fb had removed the implementation from
6923c22. Django system checks and migration consistency checks pass. Migration
`0007_booking_total_price` and `0008_alter_booking_event` are already applied in
the current local database. Run `python manage.py migrate` on other checkouts. Reproduce with:

```bash
python -m pytest booking/tests/test_booking_for_events.py -v
python -m pytest -q
```

## My Bookings

Open **My Bookings** from the event dashboard to see reservations separately
from the event cards. The page shows the event, booking number, ticket count,
total price, and status. Past and deleted events remain in the history.

`GET /api/bookings/me` requires a JWT access token and returns a JSON array
of the signed-in user's bookings in descending booking date and ID order.
Each entry includes `id`, `tickets`, `total_price`, `booking_date`,
`booking_status`, and `event`. An existing event includes `id`, `event_name`,
and `event_date`. A deleted event appears as `event: null`.

A user with no bookings receives `200` and `[]`. Requests without credentials
receive `401`.

## Cancel a booking

In **My Bookings**, choose **Cancel booking** on an eligible reservation and
confirm. This cancels all tickets in that reservation and updates its status.
Return to events to see the restored seat count.

`POST /api/bookings/<id>/cancel` requires the booking owner's JWT access
token and no request body. Before the event starts, cancellation returns
`200` with the updated booking in the same format as My Bookings. The status
becomes `Cancelled`, exactly the booked number of seats are returned, and
the stored total price is preserved.

A missing booking or a booking owned by someone else returns `404`. Anonymous
requests return `401`. Repeat cancellations, and cancellations for events
that have started or been deleted, return `400` without changing seats or
booking status. The status change and seat restoration share a transaction.

## Add seats

`POST /api/events/<id>/add-seats` requires an authenticated admin (`is_staff=True`).
Send `{"seats": 50}` to increase the current available count by 50. A successful
request returns `200` with the updated event. For example, 100 available seats
become 150. Other events and the event's remaining fields keep their values.

The increment must be a positive whole number. Invalid increments or an
addition beyond the database limit return `400` with a `seats` error. A missing
event returns `404`, signed-in users without admin privileges receive `403`,
and anonymous requests receive `401`. Rejected requests leave seats unchanged.
The database adds the increment to the current seat count in a single update.

## Verification

The assessment verification on 13 December 2026 passed all 134 Django tests
and 39 frontend tests. Lint, the production build, and the Chrome smoke check
passed. The backend coverage run measured 99% statement coverage across the
accounts and booking packages, including their tests and migrations.

Run the backend checks from `backend`.

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python -m pytest --cov=accounts --cov=booking --cov-report=term --junitxml=../reports/backend-test-results.xml
```

Run the frontend checks from `frontend`.

```bash
npm test -- --reporter=default --reporter=junit --outputFile.junit=../reports/frontend-test-results.xml
npm run lint
npm run build
```

Reports are available for the [backend](reports/backend-test-results.xml) and
[frontend](reports/frontend-test-results.xml).

There are 34 search cases, including 31 added to cover price/date bounds and
boundaries, partial case-insensitive matching, category matching, combined
filters, malformed parameters, no matches, free events, ordering, and access
permissions. Each combined-filter decoy violates exactly one condition, checking
that every supplied filter is applied. The cases passed the existing filtering
implementation immediately and are recorded as coverage improvements.

Event creation tests verify successful creation, permissions, invalid
payloads, negative prices/seats, past dates, and invalid categories, with no
events saved on rejection. Duplicate-code tests verify rejection and server-generated IDs. Six listing cases verify normal-user and admin
access, future-only results in date order, empty results, start-time exclusion,
anonymous denial, and authentication with a real JWT access token.

Existing registration parameter tests still need review: their payload assignments
do not isolate each intended field. Duplicate event codes and additional
boundary validation also need dedicated tests.

## Admin event update

`PUT /api/events/<id>` requires an authenticated admin (`is_staff=True`). Send
all editable event fields, using the same field names and validations as event
creation. The response is `200` with the saved event. Its ID and generated event
code remain unchanged, and no additional event is created. Event codes stay
server-generated and read-only. Supplying a code already used by another event
returns `400` with an `event_code` error on create or update.

Normal authenticated users receive `403`; anonymous requests receive `401`.
Invalid or incomplete payloads return `400` with field errors, leaving the event
unchanged. A missing event returns `404`. GET/POST on the detail route and PUT on
the collection route are unsupported and return `405` for an authenticated admin.

Update tests verify saved fields, a stable code and event count, normal
and anonymous access denial, four invalid values, incomplete PUT, a missing ID,
and unsupported methods. The historical missing-route RED result is preserved
in [reports/pytest-update-events-red.xml](reports/pytest-update-events-red.xml).
The current passing result is in the backend report above.

## Admin event deletion

`DELETE /api/events/<id>` requires an authenticated admin (`is_staff=True`). It
permanently deletes only the requested event and returns `204` with an empty body.
Other event records retain their saved values. Normal authenticated users receive
`403`; anonymous users receive `401`, without changing any events. A missing event
or a second deletion of the same ID returns `404`. DELETE on `/api/events` is not
supported and returns `405` for an authenticated admin.

Six tests verify successful deletion, the empty response, preservation of other
events, permission denial, missing/repeated deletion, and rejection of collection
deletion. Before implementation, three cases failed with 405 and the existing
permission/collection-method cases passed. All six now pass.

Agreed application policy: admins may permanently delete booked events. Booking
rows remain with `event = null`; all their other stored fields remain unchanged.
The integration test books two tickets through the authenticated booking API,
then deletes the event through the admin API and verifies both persistence and
null serialization. My Bookings displays **Event deleted** for these records.
The original event name and venue are unavailable after deletion.

## Screenshots

| Event dashboard | My Bookings |
|---|---|
| ![Event search and filters](reports/screenshots/event-search.png) | ![Separate My Bookings page with cancellation](reports/screenshots/my-bookings.png) |

| Landing page | Admin event controls |
|---|---|
| ![Event Ticketing System landing page](reports/screenshots/landing.png) | ![Admin event cards and controls](reports/screenshots/admin-events.png) |

## My AI Usage

Codex removed the hardcoded Django key and added isolated tests for loading
`.env`, process environment precedence, and a clear startup error if the key
is missing. The regenerated local key was verified without displaying it.

Codex moved booking details and cancellation to My Bookings, implemented event
search and filters, and tested explicit duplicate event-code rejection. Three
Codex task sessions contributed the separate booking page, event filters, and
backend validation. The integrated work was verified with 131 backend tests,
39 frontend tests, and Chromium using a temporary Django database.

Codex moved reservation details onto event cards and connected them to the
existing history and cancellation endpoints. Four new frontend tests failed
before the on-card reservations were added. All 32 frontend tests, lint, and the
production build passed after implementation.

Codex connected the event-card booking form to Django and tested ticket quantity,
sold-out and started events, duplicate submissions, rejected bookings, and
availability refresh after confirmation. All 28 frontend tests, lint, and the
production build passed.

Codex wrote five tests for the admin controls on event cards and connected
Edit, Add seats, and Delete to the existing Django endpoints. Four new cases
failed while the buttons were missing. The regular-user test passed from the
start. All 22 frontend tests now pass, along with lint and the production build.

Codex wrote tests for the staff flag in the login response and the admin event
creation form, then implemented the login field and connected the form to the
existing endpoint. All 17 frontend tests and 15 focused Django login and
creation tests passed, along with frontend lint and the production build.

Codex added the landing page and registration form and wrote four frontend
tests for navigation, account creation and sign-in, duplicate-email validation,
and pending and failed requests. They failed before the UI was added. All 13
frontend tests passed, along with lint and the production build.

Codex wrote five frontend tests for the authenticated events request, event
order and details, loading and empty states, retry, expired sessions, and
request cancellation. The cases failed on the sign-in-only screen (`41b2b4a`,
RED). Codex then implemented the dashboard. All nine frontend tests pass,
along with lint and the production build. Chrome confirmed the dashboard
against Django at desktop and mobile widths using a temporary database. The
backend suite passed 124 tests.

Codex wrote four frontend tests covering sign-in and sign-out, rejected
credentials, pending requests, and a response without an access token. All
four failed because the starter page lacked the form (`0802e98`, RED). Codex
then built the form and the Vite development proxy. The tests, lint, and
production build passed. A desktop and mobile Chrome check used a temporary
Django database and verified that the returned access token could open the
protected events endpoint. The backend regression suite passed all 124 tests.

Codex reviewed the existing frontend scaffold, verified a clean install, lint,
and production build, and documented the setup. The backend regression suite
passed all 124 tests. The frontend setup session is tracked in the
[prompt index](prompts/INDEX.md).

Codex wrote 13 tests for admin seat additions. They failed on the missing
route in RED (`3186f71`). Codex added the endpoint, validation, and atomic
increment. All 124 backend tests pass. A separate SQLite check verified that
two overlapping seat additions both contributed to the final count. During
REFACTOR, Codex removed duplicate fields from the shared event serializer
and verified that its eight fields stayed in the same order. All 124 tests pass.

Codex aligned registration, login, and the event collection routes with the
assessment paths and updated the affected tests. Four representative tests
received 301 redirects before the route changes (`1b95cdf`). All 111 backend
tests pass after alignment.

Codex wrote nine cancellation tests covering seat restoration, ownership,
repeat requests, event start time, and deleted events. The tests failed on
the missing route in RED (`c23a0cd`). Codex added the route and transactional
cancellation view. All 111 backend tests pass. A separate check against a
temporary SQLite database verified that two overlapping requests restore
seats only once.

The developer aligned the booking creation route with the assessment. Codex
updated the remaining tests to use `/book` and confirmed the success case
returned 404 against the previous route configuration (`0ada13e`). All 102
backend tests passed with the route change.

Codex wrote the first `GET /api/bookings/me` test. It gives two users bookings
for the same event and expects the signed-in user to see only their own booking.
The RED test returned 404 (`c61128d`). Codex added the authenticated list
view, route, and response serializer. The ownership test passed, and Codex
added coverage for deleted events, sorting, empty results, and anonymous
access. All 102 backend tests pass.

The developer changed Booking.event to nullable SET_NULL and generated/applied
migration 0008. Codex completed the developer-prepared deletion-history test,
corrected imports to booking.models and the event category to concert, and used
the real booking and admin deletion views in the isolated pytest database.
Assertions verify the saved tickets and total, seat reduction, event deletion,
preserved booking fields, and null event serialization. The new test passed
immediately and again on request; all 98 backend tests and Django checks pass.
This is coverage improvement for developer-written behavior, with no RED claim.
Codex updated docs and refreshed the native history snapshot with permitted
redactions; the final refresh and earlier session histories remain pending.

The developer added the booking `total_price` model field, migration, and price
calculation. Codex reproduced the keyword mismatch (`booking_total_price` versus
`total_price`), strengthened the price assertions, and added two decimal/free
event cases checking ignored client totals and preservation after event price
changes. Five booking cases failed with TypeError before the key was corrected;
all 21 booking cases and all 97 backend tests then passed. The genuine RED
commit is `d09326b`. Codex updated the docs and refreshed the native session
snapshot with permitted redactions; final and earlier histories remain pending.

Codex reproduced the booking serializer error, explained variable assignment and
serializer context, then implemented the explicitly delegated fix. Codex expanded
the booking tests (13 failing and 6 passing before the fix), made server-owned
fields read-only, and added transactional booking creation with a conditional seat
update. Codex traced a missing DELETE handler to booking commit a48b3fb and
restored the implementation from 6923c22 after the developer recalled it. All
95 backend tests pass, including 19 booking tests. The genuine RED test commit
is `11581ed`. A native snapshot of this active Codex session is linked
in the prompt index; its final refresh and earlier histories remain pending.

Codex implemented admin event deletion after writing and running six tests,
recorded genuine RED and GREEN steps, verified all 76 backend tests and Django
checks, and updated the API documentation and test report. Codex asked the
developer to decide deletion behavior for booked events and their booking history,
and recorded the explicit decisions above without implementing a speculative
Booking model.

The developer implemented the event PUT handler. Codex reviewed it, strengthened
the saved-field assertions, and added permission, invalid-input, not-found, and
method-routing tests. Nine update cases passed before the routing fix; three
exposed errors caused by sharing a collection view with the detail route.
Codex moved PUT into an admin-only detail view, removed a duplicate permissions
method, and verified all 70 tests and Django checks before preparing the GREEN
commit and pushing the genuine RED/GREEN history.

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
