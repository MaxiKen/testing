# Reliability: bounded loading and real error states

The two families of bug that made the site feel broken — a page that waits forever, and a page that quietly lies — and what replaced them.

## Why a slow API no longer freezes the page (group C)

The site is one page's worth of HTML at a time, but the data all comes from the
same place: `GET /api/apartments`, `GET /api/reviews`, `GET /api/site-settings`.
Three rules now govern how that data reaches the screen.

**1. One request, always bounded, never blocking.** `assets/js/utils/net.js` is
the only place the app calls `fetch`. Every call carries a deadline
(`AbortController` + timer), a `GET` is retried once, and a write (`POST`,
`PUT`) is never retried — a booking or a payment must not be submitted twice.
A failure arrives as a `NetworkError` whose `friendlyMessage()` is a sentence a
guest can act on ("The server took too long to answer. Please try again.").

`assets/js/data/apartments.js` loads the list once, shares that one promise
(`apartmentsReady`) with every caller, and can force a reload
(`refreshApartments()`). `data/locations.js` no longer fetches anything at all:
locations are derived from the apartments that are already in memory. Nothing
in the module graph uses a bare top-level `await fetch(...)` any more, so the
header, the footer and the first paint never wait on the network. Live admin
settings are layered over the static `data/site.json` defaults when they land
(`config.js`), and the header/footer are redrawn only if something they show
actually changed.

**2. Every data block has three states.** `assets/js/components/data-state.js`
provides the loading spinner, the "We could not load this — Try again" panel and
`gateApartmentsPage()`, which waits for the shared request and then either
renders the page or shows the retry. The retry repeats the real request and
renders the page on success. Pages that used to render a confident lie —
"No apartments match", "Your wishlist is empty", "Location not found" — now
distinguish "nothing here" from "we could not load this".

**3. Page listeners die with the page.** The router re-imports a page's script
on every soft navigation, so a `document.addEventListener(...)` inside a page
script used to stack up: after a few pages, one `Escape` press ran five
handlers. Page scripts now use `onPage(target, type, handler)` and
`onPageTeardown(fn)` from `assets/js/utils/page-scope.js`; the router opens a
scope before the page script runs and closes it on the next navigation, removing
the listeners and running the teardowns. Listeners that belong to the chrome
(header menu, contact dock, the router itself) are bound once and kept.

**Promo bar:** one renderer (`components/notice.js`), mounted outside `<main>`,
never rebuilt while the same promo is on screen, and a dismissal is stored
against that promo's text — so it stays dismissed on the next visit, while a
newly written promo still shows up.

## Cache-first: the page is there before the network is (slow connections)

Bounded loading fixed "frozen forever". It did not fix the other half of the
complaint on a slow mobile connection: a first paint that waits for the network
at all. Twenty seconds of skeleton reads as a broken site, even when the request
eventually succeeds.

So the three read-only collections now start from the device:

| What | Where it is saved | Shown |
|---|---|---|
| Apartments | `localStorage` (`mosphat_cache:1:apartments`) | immediately, then replaced by the fresh list |
| Owner settings (phone, colours, promo, hero) | `mosphat_cache:1:site-settings` | applied before the first paint |
| Published reviews | `mosphat_cache:1:reviews` | immediately, then replaced |

`assets/js/services/cache-service.js` owns those entries: namespaced, versioned
(bumping `SCHEMA` throws away old shapes), capped at 400 KB, and silent when
storage is disabled or full. Nothing in it can grant access to anything, and
anything that must be exact — availability, a quote, a booking, a payment, the
admin panel — still comes only from the server.

Three consequences, all of them deliberate:

1. **A repeat visitor sees the real page in the first paint.** In a local smoke
   run the home page painted real cards at ~180 ms with a 1.5 s API; before, it
   painted a spinner until 1.5 s.
2. **A failed refresh is not an error when there is something to show.** The
   page keeps the saved list and adds one quiet line — "Showing the apartments
   saved on this device 5 minutes ago. We could not reach the server just now." —
   with a Refresh button. The scary red panel is reserved for a first visit with
   nothing saved.
3. **A slow refresh says so.** After five seconds the spinner becomes "Still
   trying — the connection is slow." with a *Try again now* button, instead of
   waiting silently for the deadline.

## Fewer round trips on the server

The same complaint from the other side: every read used to run
`CREATE TABLE IF NOT EXISTS` before its `SELECT`. That is a second round trip, it
takes a lock, and several page requests arriving together (apartments +
settings + me) queued behind each other — the fastest way to turn a cold start
into a timeout and a timeout into a bare `502`.

- `netlify/functions/_lib/db.mjs` adds `ensureOnce()`, one shared setup promise
  per table per instance. Concurrent requests share it; a failed setup is
  forgotten so the next request retries instead of failing forever.
- The same module adds `query()` (one quick retry for a *read* only — never for a
  write, which must not be applied twice), `queryWithSchema()` (a read that hits
  a missing table creates it and tries again instead of returning an error) and
  `withTimeout()`.
- `GET /api/activity` is now a **single** statement: rows, total and the summary
  counts come back together (`COUNT(*) OVER ()` and `FILTER (WHERE …) OVER ()`),
  and the SQL is built with `$1` placeholders in `buildListQuery()` so it can be
  tested without a database. The old version passed `""` to a `::date` cast on
  every unfiltered read — a cast error waiting to happen.
- The session lookup inside the auth helper now gives up after four seconds, so
  a slow sign-in service produces "please sign in", not a hung function.

## When nothing seems to deploy

If pushes stop producing deploys, the site is not necessarily broken:

- **Netlify → Deploys** lists every build. A deploy that turns red in ~13 seconds
  with no error message, and a commit that produces *no* deploy at all, mean the
  project is not building — usually an account usage or billing limit rather
  than the code. Netlify's own status page (`netlifystatus.com`) tells you
  whether the platform itself is having a bad day.
- **Netlify → Team → Usage** shows build minutes, bandwidth and function
  invocations for the month. Exceeding an included allowance can stop builds and
  can leave function calls answering `502`.
- **`/api/health`** (or admin → Activity Log → Check connection) answers in a few
  seconds whether the deployed site can reach its database, sign-in and storage.
  A healthy answer while pages still fail points at the domain or the network,
  not the database.

The site now survives the second case: pages render from the device cache with a
quiet note, the admin panel says what happened, and no endpoint returns an empty
`502` where a sentence would do.
