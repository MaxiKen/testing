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
