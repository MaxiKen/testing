# Mosphat Luxury Apartment

A responsive shortlet apartment website for **Mosphat Luxury Apartment, Boya
Street, behind Item 7, Mabushi, Abuja** — **HTML5, CSS3 and vanilla JavaScript
(ES modules)** in the browser, **Netlify Functions** on the server, **Neon
Postgres** for the data.

There is no build step: the files in this repository are the files the browser
receives. The parts that need a server (apartments, availability, bookings,
payments, accounts, reviews, uploads) are functions under
`netlify/functions/`, called over `/api/*`.

Known details already set:

- WhatsApp / phone: **0810 007 2678**
- Instagram: **@mosphatluxuryapartment**
- Address: **Boya Street, behind Item 7, Mabushi, Abuja, FCT, Nigeria**
- Google Maps search link for that address
- Permanent contact dock on every page: WhatsApp, Instagram, email and location

> ⚠️ Content that comes from the database (apartments, photos, prices,
> availability, reviews) is edited in the **Admin panel**, not in this
> repository. Confirm the email `hello@mosphatluxuryapartment.com` and the
> domain `mosphatluxuryapartment.com` in `assets/js/config.js`, in the page
> `<head>` tags, `sitemap.xml` and `robots.txt` before launch.

## Design notes

- Contact strip, centred MOSPHAT masthead and sticky uppercase navigation.
- Ivory/terracotta palette, Manrope type and Instrument Serif italic accents.
- Oversized headline and three-photo editorial collage on the homepage.
- Alternating borderless apartment rows; filters stay visible on desktop.
- The layout is driven by the live inventory, so adding or removing an
  apartment never needs an HTML edit.

## 1. How to run

ES modules need a server, and most pages call `/api/*`, so a plain static file
server is not enough — the pages will load, but nothing from the database will.

```bash
npm install          # once: the function dependencies + the test runner's jsdom
npm start            # npx netlify dev — site on http://localhost:8888, /api/* works
```

The functions need the environment variables from **`## 17. Deploy checklist`**
below (a `.env.local` file is enough locally). Without `DATABASE_URL` the API
answers `DATABASE_URL is not configured.` — by design, rather than pretending
the site is empty.

Checks, exactly what CI runs:

```bash
npm test             # the whole suite (about 5 seconds)
npm run check        # the static site only: links, icons, headers, parsing, imports
```

Opening `index.html` as a file, or serving it with `python -m http.server`,
loads the shell and then leaves every data-driven page in its "could not load"
state.

## 2. Project structure

```
mosphat/
├── index.html                  Homepage
├── pages/                      All inner pages (25)
│   ├── apartments.html         Listing + search/filters/sort/pagination
│   ├── apartment-details.html  One template for every apartment (?slug=)
│   ├── locations.html / location-details.html
│   ├── booking.html / booking-success.html / booking-lookup.html
│   ├── login / register / forgot-password / reset-password / profile / edit-profile
│   ├── my-bookings.html / wishlist.html
│   ├── about / contact / faq / reviews
│   ├── admin.html              Owner's control panel (noindex)
│   └── privacy / terms / cancellation / cookie / 404
├── assets/
│   ├── css/                    variables.css + modular CSS
│   ├── js/
│   │   ├── config.js           Business settings (edit me)
│   │   ├── version.js          Build stamp, bumped on every deploy
│   │   ├── data/               Live data from /api/* (apartments, reviews, locations)
│   │   ├── services/           Availability, session, API client, storage
│   │   ├── components/         header, footer, dock, cards, calendar, search…
│   │   ├── utils/              formatters, validators, date helpers, bounded fetch
│   │   └── pages/              One script per page type
│   ├── icons/                  32px favicon, 192/512 app icons, apple-touch-icon
│   ├── og-image.png            Social preview (1200×630)
│   └── images/  videos/        Your media (apartments are uploaded in Admin)
├── data/                       site.json, amenities.json, notice.json
├── netlify/functions/          /api/* handlers + _lib (auth, dates, env, guard)
├── tests/                      The committed test suite (node --test + jsdom)
├── netlify.toml  _headers      Routing (404 too), CSP and cache rules
├── favicon.ico                 Root icon for anything that asks for one
└── sitemap.xml  robots.txt  manifest.webmanifest  sw.js  README.md
```

## 3. Change colours and fonts

Edit **`assets/css/variables.css`** only. Every colour, font, spacing,
radius, shadow and z-index is a CSS variable there; the whole site
updates consistently. Fonts are loaded in each page `<head>`
(Google Fonts: Manrope + Instrument Serif) — change the link and the
`--font-heading` / `--font-body` variables together.

## 4. Change logo and business name

In **`assets/js/config.js`**: `businessName`, `logoText` (letter mark)
or `logoImage` (e.g. `"assets/images/logo/logo.png"`).
Also update the brand name in page `<title>` tags (find & replace
"Mosphat Luxury Apartment") and the hero headline in `index.html` if desired.

## 5. Change contact details

In **`assets/js/config.js`**: `phone`, `phoneHref`, `email`,
`whatsapp` (country code, no `+`), `address`, `mapsUrl`,
`instagramHandle` and `socials`. Header, footer, Contact page and the
permanent social/contact dock read from here automatically.

## 6. Add an apartment

Apartments live in Postgres and are edited in the **Admin panel**
(`/pages/admin.html`) — name, slug, location, description, price, bedrooms,
bathrooms, guests, beds, amenities, photos and videos. Set an apartment to
**inactive** to hide it from guests without deleting its bookings.

Nothing in this repository needs editing to add a listing.

## 7. Add a location

A location is derived from the apartments that exist: it appears as soon as one
active apartment is in it, and disappears when the last one leaves. The name,
city and description come from the apartment records; `assets/js/data/locations.js`
groups them and adds the map/search detail. Locations with no active apartments
are never offered to guests (homepage, directory, search suggestions, filters,
footer).

## 8. Apartment photographs

Upload them in the **Admin panel** (Neon Object Storage, served through
`/api/media`). Recommended: JPG/WebP, ~1600px wide, first photo is the cover,
12 per apartment if you want the same card thumbnails and “12 photos”
presentation. Always write real `alt` text — the gallery, cards and the lightbox
all use it.

## 9. Apartment videos

A video is either a hosted MP4 (`assets/videos/apartments/tour.mp4`) or a
YouTube/Vimeo link, set on the apartment in Admin. No video set = no video
section and no badge on the card. The video plays on the apartment's own page;
the homepage does not feature one.

## 10. Edit prices

Price per night, cleaning fee, deposit and discount are edited per apartment in
**Admin**. Currency is Nigerian Naira (₦), formatted with `Intl.NumberFormat`
(`en-NG`). Change currency in `config.js` (`currency`, `currencySymbol`,
`locale`); do not invent exchange rates for multi-currency — that needs a real
rates source.

## 11. Add amenities

Add one entry to **`data/amenities.json`**
(`"pool": { "label": "Swimming pool", "category": "Outdoor" }`), then tick it on
an apartment in Admin. Filters and the grouped amenity lists pick it up on their
own.

## 12. Configure pagination

`pageSize` in `config.js` (default 9). Guests can also switch 9/12/18 per page on
the listing page. Pagination always applies to the *filtered* result set and
resets to page 1 when filters change.

## 13. Booking settings

`config.js → booking`: default minimum stay, service-fee/tax percents
(0 = hidden, nothing invented), payment method labels. Per-apartment `minStay`,
fees and cancellation text are edited in Admin.

**Availability is decided by the server, never by the page.** The calendar, the
listing's date filter, the "Book now" button and booking step 1 all read
`GET /api/availability`, which merges the nights the owner blocked with the
nights a confirmed booking already holds — the same data `POST /api/bookings`
checks before it accepts a stay. A night is a night from check-in up to, but not
including, check-out, and "today" is today in Abuja on every device.

When the answer cannot be fetched the page says **"we could not check
availability"** and refuses to promise the dates. It never shows a night as free
because a request failed.

## 14. How the front end talks to the server

Page code never touches the database: it calls functions under
`netlify/functions/`, through `assets/js/services/api-service.js` (every call is
bounded by `utils/net.js`, so nothing on a page can wait forever).

| What the page needs | Endpoint |
|---|---|
| Listings, one apartment | `GET /api/apartments` |
| Free/blocked nights (one, or up to 40 apartments) | `GET /api/availability?apartmentId=…` / `?apartmentIds=a,b,c` |
| Create a booking | `POST /api/bookings` (signed in; 401 `account_required`, 409 `email_mismatch`) |
| Look up / cancel a booking | `GET /api/bookings?reference=…&email=…`, `POST /api/bookings/:reference/cancel` |
| Start a Paystack payment | `POST /api/paystack/init` → `authorization_url` |
| Confirm a payment | `GET /api/paystack/verify?reference=…` and the signed webhook |
| Sign in, register, reset a password | `/api/auth/*` (proxied to Neon Auth) |
| Who am I | `GET /api/me` — the only source of truth for the header and My Bookings |
| Published reviews | `GET /api/reviews` |
| Newsletter | `POST /api/newsletter` |
| Uploads (admin) | `POST /api/upload`, served by `GET /api/media?key=…` |

`_lib/guard.mjs` puts a rate limit on every public write (newsletter, reviews,
auth, uploads, availability) and refuses a write that arrives from another site;
`_lib/auth.mjs` checks the Neon Auth session, and the admin endpoints check the
role as well. Nothing is trusted because the browser said so.

## 15. What is real, and what is still placeholder

**Real, end to end:**

- **Apartments, prices, photos, videos** — Postgres, edited in Admin, uploaded to
  Neon Object Storage.
- **Availability** — owner blocks plus confirmed bookings, decided on the server.
- **Accounts** — Neon Auth (sign up, sign in, password reset by email, session
  cookie). The header and My Bookings ask `/api/me`; a browser flag can never
  make the site believe in an account the server does not have.
- **Bookings** — one row in `bookings`, owned by a signed-in account. A booking
  can be looked up with reference + email and cancelled while it is upcoming.
- **Payments** — Paystack: initialize, verify, and a signed webhook. The payment
  date and time (Abuja time) are stored with the booking; a card number never
  touches this site.
- **Reviews** — only what the owner publishes from Admin.
- **Newsletter** — addresses are stored (`newsletter_subscribers`), not merely
  thanked.
- **404** — `netlify.toml` sends unknown paths to `pages/404.html` with a real
  404 status.

**Still placeholder (by design, until the owner supplies them):**

- Business copy in `data/site.json` (address wording, tagline, socials).
- The seeded apartment photography: stock images, to be replaced with the
  owner's own photographs in Admin.
- `sitemap.xml` is written by hand — add a page there when you publish one.

## 16. What the site does in the browser

Live listings and counts, location autocomplete, every filter (location, price
and slider, type, bedrooms, bathrooms, guests, amenities, featured/verified/
family/pet/offers, **date availability from the server**), sorting, filter chips
and clear-all, pagination, apartment details with gallery and lightbox
(keyboard + swipe), video playback, the availability calendar with min-stay and
price calculation, 3-step booking with validation and a price breakdown,
booking lookup, wishlist, profile editing, booking history with tabs and
cancellation, FAQ accordion, share/copy link, toasts, confirmation modals,
filter drawers, card photo carousels, the permanent WhatsApp/Instagram/email/
location dock and the mobile booking bar.

The service worker keeps the last page you visited available offline and never
serves an old build after a deploy (see *Caching rules* below).

## Scalability check

The listing is filtered, sorted and paginated in the browser on the set the
server returned, and the server caps what it sends. Search behaves the same way
at 3, 10, 50, 100 and 500 apartments: the filter/sort/paginate pipeline never
depends on the size of the set, and the calendar groups by apartment rather than
by night, so one long stay cannot slow a page down.

## Accessibility & SEO notes

Semantic HTML, breadcrumbs, labels + inline errors on forms, visible focus
states, keyboard-operable lightbox/calendar, reduced-motion support, lazy-loaded
images, unique titles and meta descriptions, a real canonical URL and Open Graph
preview (`assets/og-image.png`, 1200×630) on every page, a favicon and a 180×180
Apple touch icon, `sitemap.xml`, `robots.txt` (private pages excluded), and
Schema.org `Apartment` structured data on detail pages (no VacationRental
rich-result eligibility is assumed).

`tests/site.test.mjs` enforces the mechanical half of this on every push: every
page has a title, a description, a canonical, an icon and an `<h1>`, and every
internal link, asset and import resolves to a real file.

## Editing content (this replaces any earlier instructions about editing JS data files)

| File in `data/` | Controls |
|---|---|
| notice.json | Top notice: `enabled` true/false, text, link, `scroll`, optional `startDate`/`endDate` (YYYY-MM-DD) |
| site.json | Phone, email, address, socials, office (`office.show`) — the Admin panel's Site Settings win over these defaults |
| amenities.json | Amenities and property types |

Listings, prices, photos, videos, blocked nights and reviews are **not** files —
they live in Postgres and are edited in Admin (see sections 6, 8, 10, 13).

Keep the quotes and commas valid: a broken JSON file stops the pages from filling
in (the notice alone just hides). Before launch, replace the placeholder office
address and sample notice, and upload the owner's real photographs. Compress real
photos to WebP, about 1200px wide and under 200 KB.

## 17. Deploy checklist

**Environment variables** (Netlify → Site settings → Environment variables; the
same names in `.env.local` for `netlify dev`):

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Neon Postgres (pooled connection string) |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` | Neon Auth: sign-in, sessions, password reset |
| `PAYSTACK_SECRET_KEY` | initialize + verify + webhook signature |
| `ADMIN_EMAILS` | comma-separated addresses that get the admin role |
| `NEON_AWS_ACCESS_KEY_ID`, `NEON_AWS_SECRET_ACCESS_KEY`, `NEON_AWS_REGION`, `NEON_AWS_BUCKET` | photo and video uploads |

**Before the first deploy**

1. `npm install && npm test` — the suite must be green.
2. Confirm the domain in canonical URLs, `og:url`, `sitemap.xml`, `robots.txt`
   and `assets/js/config.js`.
3. Confirm `hello@mosphatluxuryapartment.com` is a real, monitored mailbox.
4. Set the environment variables above; `ADMIN_EMAILS` must include the owner.

**On Netlify**

5. Build command: **none**. Publish directory: **`.`**. Functions:
   **`netlify/functions`**. (All three are already in `netlify.toml`.)
6. Paystack dashboard → Webhook URL:
   `https://mosphatluxuryapartment.com/api/paystack/webhook`.
7. Enable HTTPS (automatic) and confirm the `Strict-Transport-Security` header
   is served from `_headers`.

**Every deploy**

8. Bump `APP_VERSION` in `assets/js/version.js` and `CACHE_NAME` in `sw.js`.
9. Push; CI runs the suite; Netlify deploys.
10. Smoke-check in a private window: the home page, the listing, one apartment
    (calendar shows the server's blocked nights), sign in, a booking, an unknown
    URL (`/this-does-not-exist` must return 404 with our page), and the share
    preview (og:image should be the 1200×630 card).

## One source of truth (SPA + SEO HTML)

There is **one** set of pages, not two. Every route is a real full HTML
document (`index.html`, `pages/*.html`) that works on a cold load, for
crawlers, and for social previews. The SPA layer (`assets/js/components/router.js`)
does not keep a second copy of the pages: on navigation it fetches that
**same** HTML file, swaps only `<main>`, syncs `<title>`/meta/canonical/OG,
and re-imports the same `assets/js/pages/<page>.js`.

So a change to a page means editing that one HTML file plus its one page
script — never two places. Header, footer, notice and config are rendered
from single components (`components/header.js`, `components/footer.js`,
`components/notice.js`, `config.js`).

### Caching rules (why an old version must never stick around)

| Layer | Setting | Effect |
|---|---|---|
| `router.js` | no HTML memoisation, `fetch(..., {cache: "no-store"})` | Soft navigation always gets the current HTML |
| `sw.js` (`CACHE_NAME`, versioned) | network-first for HTML/JS/CSS/JSON, `cache: "no-store"` | Deploys appear immediately |
| `sw.js` offline fallback | cached copy of **that exact URL** only | No longer shows the home page (or another page) when a request fails |
| `_headers` | `/*.html` and `/assets/*`: `max-age=0, must-revalidate` | Browsers and the Netlify CDN revalidate, so old JS/CSS is not served for days |
| `assets/js/version.js` | `APP_VERSION` | Check the console (`Mosphat build …`) or `<html data-app-version>` to confirm a tab runs the latest deploy |
| new service worker | reloads the tab once on `controllerchange` | An open tab picks up the new build instead of the old cached one |

When you deploy, bump `APP_VERSION` in `assets/js/version.js` and the
`CACHE_NAME` in `sw.js` together (the current build is `2026.12.26.5` /
`mosphat-v20`), and add `Cache-Control: no-cache` for anything new that the
browser must re-fetch — `/sw.js` and `manifest.webmanifest` already have it in
`_headers`.

## Payment records and the owner notification

A payment is never recorded or shown as a bare date — it always carries the
date **and** the time (Abuja time, e.g. `24 Dec 2026 · 4:42 PM (WAT)`),
formatted by `formatDateTime()` in `assets/js/utils/formatters.js`.

| Where | What shows |
|---|---|
| `booking-success.html` (guest receipt card, PDF, PNG, Copy Receipt) | Payment date & time, plus when the booking was made |
| My Bookings (`assets/js/pages/account.js`) | Payment date & time on every paid booking — merged from Neon (`paid_at`) so it matches Admin |
| Admin → Bookings | A `Booked` column and a `Payment Date & Time` column (`paid_at`, or "Not paid yet") |
| WhatsApp message to the owner | Text only: reference, Paystack ref, guest, stay dates, amount, payment date & time, status |

The owner is notified **by message only — no receipt pictures**. `booking.js`
opens `https://wa.me/<CONFIG.whatsapp>?text=…`, where `CONFIG.whatsapp` is the
number saved in Admin → Site Settings (`/api/site-settings`), falling back to
`data/site.json`. The PNG/PDF receipt buttons stay available to the guest for
their own copy; they never auto-share an image.

`paid_at` and `paystack_ref` live on the `bookings` table and are written by
both `netlify/functions/paystack-verify.mjs` and `paystack-webhook.mjs` from
Paystack's `tx.paid_at`, so the timestamp is the real payment moment even if
the guest closes the browser before returning.

## Install-as-app note (profile page)

`pages/profile.html` shows a calm, optional card below the account details
("Keep Mosphat one tap away"): plain-language steps per device (iPhone/iPad,
Android, Computer), a note when the page is opened inside WhatsApp/Facebook/
Instagram, and an "Add to home screen" button when the browser supports the
one-tap install prompt. It is not a pop-up and never covers content.

- It hides itself when the site is already running as an installed app.
- "Hide tip" remembers the choice for 90 days (`mosphat_install_note_hidden_until`).
- The bottom-left pill in `app.js` and this card share one install state via
  `assets/js/components/install-app.js`, so the prompt is never requested twice.

Styling lives in `assets/css/fixes.css` (`.install-note`), using the editorial
style: serif heading, small-caps labels, numbered steps, one column on phones.
## Booking rules that live on the server

Anything a guest could tamper with is decided in `netlify/functions/bookings.mjs`:

- dates must be `YYYY-MM-DD`, in the future (Abuja time), and check-out after check-in;
- stays longer than 90 nights are refused and asked to contact us;
- nights the admin blocked (`blockedDates`, single days or `start:end` ranges) are refused;
- the apartment must exist, be bookable (`data.available`), and sleep the number of guests asked for;
- the price is **recomputed** from the apartment row (nightly × nights − discount + cleaning), so the
  browser's `totalAmount` can never lower what Paystack charges. `paystack-init` then charges the stored
  amount, and `paystack-verify` only confirms when the payment covers it.

## Accounts come before money

Every stay and every payment belongs to a guest account:

- `POST /api/bookings` calls `requireUser(req)` first and answers `401 code: "account_required"` when nobody
  is signed in. The row it writes carries `user_id`, so a booking always has an owner.
- The email on a booking must be the signed-in account's email (`409 code: "email_mismatch"` otherwise), which
  keeps a receipt from being filed under an unrelated address.
- `paystack-init` also requires a session and only initialises a payment when the booking's `user_id` (or, for
  bookings older than accounts, its guest email) belongs to that session. Paystack is sent the account email,
  never the address the browser asked for.
- Booking a stay therefore asks for a password in the payment step — one field, reusing the name, email and
  phone already typed. If the email already has an account, the same password signs the guest in instead.

Password reset (`pages/forgot-password.html` → `pages/reset-password.html`) goes through Neon Auth:
`POST /api/auth/request-password-reset` with `redirectTo` pointing at our reset page, then
`POST /api/auth/reset-password` with the token from the email link. The confirmation message is identical
whether or not the address has an account, so the page cannot be used to discover who has signed up.

## Cancelling and editing

- Guests cancel with `POST /api/bookings` and `{ action: "cancel", reference, email }`. Both must match
  the booking, the stay must not have started, and cancelling twice is harmless (it returns the row).
  The dates are released the moment the row becomes `cancelled`.
- A guest's My Bookings page shows the cancel button for their own server bookings as well as the local
  copy, calls the API first, and only then updates the browser — so a failure is visible instead of
  pretending the booking was cancelled.
- A booking is mirrored into the browser only **after** the server accepts it, so a rejected request
  cannot leave a phantom booking behind.
- `PATCH /api/me` saves name, phone and country for the signed-in guest. The sign-in email stays owned
  by the auth provider and is read-only in the form.

## Who can see a booking

Bookings hold a guest's name, email, phone and stay dates, so `GET /api/bookings`
answers differently depending on who is asking:

- **`?reference=…&email=…`** — the guest-facing lookup used by "Find my booking".
  Both must match or the answer is a 403. This works from any device.
- **`?reference=…` alone** — a public receipt: status, apartment, dates, total and
  the guest's name, but **never** their email, phone or notes (`redactBooking`).
  The receipt page fills those back in from the copy saved in the guest's browser.
- **`?email=…` alone** — private. Requires a signed-in session and only returns
  that session's own bookings, otherwise 401/403.
- **`?all=1`** — admin only.

Booking references are now 8 hex characters (4+ billion combinations) instead of 6,
so a reference cannot realistically be guessed by someone looking for a receipt.

Serverless functions log the real error and return a plain message — database and
provider errors no longer reach the browser. `/api/health` reports only whether a
service is reachable. Uploaded media is served with a strict media content-type
(anything else is forced to download) plus `nosniff` and a sandboxing CSP, so an
uploaded file can never run as page content on our domain.

## Home page content that now actually appears (group D)

Four things were built but never shown, because the home page had no place to
put them. They are all in place now, and each one stays invisible until it has
something real to show — so nothing on the page reserves empty space.

| Feature | Where it comes from | When it appears |
|---|---|---|
| **Hero photo collage** | Admin → Site Settings → *Home page hero photos* | Only when "Show the photo collage" is ticked **and** at least one photo is set. One photo uses the full width; three make the collage. |
| **Guest reviews** | Real reviews in the database | Only when there is at least one review. |

**Videos:** the Admin video box accepts YouTube and Vimeo links, which cannot
play inside a `<video>` tag. `assets/js/components/video-embed.js` recognises
`youtube.com/watch`, `youtu.be`, `youtube.com/shorts`, `youtube.com/live` and
`vimeo.com/<id>`, and renders the correct embed (YouTube uses the no-cookie
player). Anything else is treated as a normal video file.

**Reviews:** the Admin review form now picks the apartment **from a list of
names**, never a pasted internal id.

**Newsletter:** the footer form used to only show a thank-you message. It now
saves the address (`POST /api/newsletter`, table `newsletter_subscribers`,
duplicates ignored). Admin → Site Settings shows the subscriber count, the list,
a "Copy all emails" button and a Remove button for each address. The same
handler serves every page and survives in-app navigation without duplicating
itself (`assets/js/components/newsletter.js`).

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
