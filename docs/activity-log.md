# The activity log

The last tab in the admin panel answers the question the owner actually asks:
*who came to the site, and what did they do?* Sign-ins, searches, apartment
views, bookings, payments and cancellations each become one row.

## What one row looks like

The table has the four columns that were asked for, and nothing else:

| Date & time (WAT) | User | Activity type | Activity or interest |
|---|---|---|---|
| 26 Dec 2026, 14:08 | **Ada Obi**<br>ada@example.com | Payment | Paid NGN 85,000 · MS-4821 |
| 26 Dec 2026, 14:02 | *Guest (not signed in)* | Search | Searched "2 bedroom mabushi" · guests=2 |

- **Date & time** is stored in UTC and shown in West Africa Time, so two owners in
  two time zones reading the panel see the same clock.
- **User** is the signed-in account, filled in by the server from the session
  cookie — never from the browser. A visitor who is not signed in is a guest,
  which is still worth knowing: most searches are made by guests.
- **Activity type** is one of a fixed list (`netlify/functions/_lib/activity.mjs`):
  login, logout, sign-up, apartment viewed, search, booking created, payment,
  booking cancelled, newsletter sign-up, contact message.
- **Activity or interest** is a short sentence in plain words — the search words,
  the apartment name, the amount paid and the booking reference.

## How it is recorded

Pages post one event to `POST /api/activity`:

```js
ActivityService.view(apartment);            // "Viewed Executive Suite"
ActivityService.search("2 bedroom", { guests: 2 });
```

`assets/js/services/activity-service.js` is deliberately modest: one POST with
`keepalive` (so it survives the navigation that usually follows), errors
swallowed, and identical events within two seconds collapsed into one — a page
that re-renders three times still writes one row. It never delays a page: the
call is fire-and-forget, so the guest's click is never waiting on the log.

Server-side events (a booking, a cancellation, a confirmed payment) are written
by the function that performs them, through `recordActivity()`, which never
throws. **A log line is never more important than the booking it describes.**

Nothing secret is stored: no passwords, no tokens, no card data. Only the event,
its one-sentence description, the path, and the signed-in user's email and name.

## Reading it

`GET /api/activity` is **admin-only** and filters in SQL, so a year of activity
never travels to the browser:

```
GET /api/activity?type=payment&q=ada&from=2026-12-01&to=2026-12-31&limit=50&offset=0
```

It returns the page of rows, the total for the current filter, and counts for the
summary cards (sign-ins, searches, views, payments). The admin check runs
*before* the database is touched, so an unauthenticated request is refused
without the function creating tables or opening a connection.

One request is one round trip. The rows, the total and the summary counts come
back from a single statement (`COUNT(*) OVER ()` and `FILTER (WHERE …) OVER ()`),
and the table is created once per function instance rather than before every
read — seven sequential database hops used to be able to outlast the function's
time limit, and a function the platform kills answers with an empty `502` that
the panel can only show as "Request failed (502)". If the log really cannot be
read, the endpoint answers `503` with a sentence and a code, and the panel shows
that sentence with a retry.

In the panel, the search box looks at the user's name, their email and the
activity sentence; the type and date filters narrow the same query; **Export CSV**
downloads the page you are looking at. `DELETE /api/activity?before=YYYY-MM-DD`
(same admin check) is the housekeeping switch for old rows.

Administrators browsing `/pages/admin.html` are not logged — the owner reading
their own dashboard should not bury the guests' activity.

## Why it is a separate table

`activity_log` is created by the function that first needs it
(`ensureActivityTable`) and indexed on `created_at` and `(type, created_at)`,
because the only queries are "newest first" and "only this type, newest first".
Keeping it apart from bookings and users means the log can be pruned without
touching the business records, and a slow log query can never hold up a booking.
