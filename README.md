# Mosphat Luxury Apartment — Sample 3 — Editorial Masthead (Frontend Only)

A complete, responsive shortlet apartment website for **Mosphat Luxury
Apartment, Boya Street, behind Item 7, Mabushi, Abuja**, built with
**HTML5, CSS3 and vanilla JavaScript (ES modules)** — no frameworks,
no backend and no build step.

It currently contains **3 placeholder apartments in 1 real location**:
Luxury One-Bedroom, Luxury Studio and Luxury Two-Bedroom. Each apartment
has **12 different demo photos**, and no apartment photo is shared with
another apartment. Apartment cards include previous/next arrows,
thumbnails and a photo counter; the details page opens the full gallery.

Known details already set:

- WhatsApp / phone: **0810 007 2678**
- Instagram: **@mosphatluxuryapartment**
- Address: **Boya Street, behind Item 7, Mabushi, Abuja, FCT, Nigeria**
- Google Maps search link for that address
- Permanent contact dock on every page: WhatsApp, Instagram, email and location

> ⚠️ Before going live, replace the placeholder apartment prices,
> configuration, policies and Unsplash photos with the real details and
> photographs. Confirm the placeholder email
> `hello@mosphatluxuryapartment.com` and domain
> `mosphatluxuryapartment.com` in `assets/js/config.js`, page `<head>`
> tags, `sitemap.xml` and `robots.txt`.

## Design notes

- Contact strip, centred MOSPHAT masthead and sticky uppercase navigation.
- Ivory/terracotta palette, Manrope type and Instrument Serif italic accents.
- Oversized headline and three-photo editorial collage on the homepage.
- Alternating borderless apartment rows; filters stay visible on desktop.
- The three samples share the same Mosphat data and booking behaviour,
  so the chosen design can be kept without rebuilding the content.

## 1. How to run

ES modules require a local server (opening `index.html` as a file will
block module imports in most browsers).

- **VS Code:** install the *Live Server* extension → right-click
  `index.html` → **Open with Live Server**.
- **Any static server:** `npx serve .` or `python -m http.server 8000`,
  then open `http://localhost:8000`.
- **Hosting later:** upload the whole folder to any static host
  (Netlify, Vercel, Cloudflare Pages, cPanel `public_html`, …).

## 2. Project structure

```
shortlet-v3/
├── index.html                  Homepage
├── pages/                      All inner pages (23)
│   ├── apartments.html         Listing + search/filters/sort/pagination
│   ├── apartment-details.html  One template for every apartment (?slug=)
│   ├── locations.html / location-details.html
│   ├── booking.html / booking-success.html / booking-lookup.html
│   ├── login / register / forgot-password / reset-password / profile / edit-profile
│   ├── my-bookings.html / wishlist.html
│   ├── about / contact / faq / reviews
│   └── privacy / terms / cancellation / cookie / 404
├── assets/
│   ├── css/                    variables.css + design.css (this sample) + modular CSS
│   ├── js/
│   │   ├── config.js           Business settings (edit me)
│   │   ├── data/               apartments, locations, amenities, reviews, bookings
│   │   ├── services/           Data-access layer (swap for API calls later)
│   │   ├── components/         header, footer, social dock, cards, search…
│   │   ├── utils/              formatters, validators, date helpers
│   │   └── pages/              One script per page type
│   ├── images/  videos/        Your media (demo photos currently load from Unsplash)
├── sitemap.xml  robots.txt  README.md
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

Open **`assets/js/data/apartments.js`**, copy an existing object,
paste it, and edit: unique `id`, `slug` (URL), `name`, `locationId`,
city/state/neighbourhood, `propertyType`, `description`,
`pricePerNight`, `bedrooms`, `bathrooms`, `maxGuests`, `beds`,
`amenities` (ids from `data/amenities.js`), `images`, optional
`videos`, fees (`cleaningFee`, `deposit`, `discountPercent`),
`minStay`, check-in/out times, `houseRules`, `featured`,
`status: "active"`. That is all — no HTML edits. Set
`status: "inactive"` to hide an apartment without deleting it.
Keep `rating: null, reviewCount: 0` until you have genuine reviews.

## 7. Add a location

Open **`assets/js/data/locations.js`**, copy an object, edit `id`,
`slug`, `name`, city/state/country, `description`, `image`,
`landmarks`. Then point at least one apartment's `locationId` at it.
Locations with no active apartments are automatically hidden from
guests (homepage, directory, search suggestions, filters, footer).

## 8. Apartment photographs

Put files in `assets/images/apartments/<apartment-slug>/` and reference
them in the apartment's `images` array, e.g.
`{ src: "assets/images/apartments/palm-residence/living-room.jpg", alt: "Living room" }`.
Paths are resolved from the site root. Recommended: JPG/WebP,
~1600px wide, first image is the cover. Keep 12 images per apartment if you want the same card thumbnails and “12 photos” presentation. Always write real `alt` text.

## 9. Apartment videos

Add to the apartment's `videos` array:
`{ title: "Full tour", src: "assets/videos/apartments/tour.mp4", poster: "assets/images/…/cover.jpg" }`.
Hosted MP4 URLs also work. Empty array = no video section, no badge.
The video plays on the apartment's own page; the homepage no longer features one.

## 10. Edit prices

`pricePerNight`, `cleaningFee`, `deposit`, `discountPercent` per
apartment in `data/apartments.js`. Currency is Nigerian Naira (₦),
formatted with `Intl.NumberFormat` (`en-NG`). Change currency in
`config.js` (`currency`, `currencySymbol`, `locale`); do not invent
exchange rates for multi-currency — that needs a backend rates source.

## 11. Add amenities

Add one entry to **`assets/js/data/amenities.js`**
(`pool: { label: "Swimming pool", category: "Outdoor" }`), then use
its id in apartments. Filters and grouped amenity lists update alone.

## 12. Configure pagination

`pageSize` in `config.js` (default 9). Guests can also switch
9/12/18 per page on the listing page. Pagination always applies to
the *filtered* result set and resets to page 1 when filters change.

## 13. Booking settings

`config.js → booking`: default minimum stay, service-fee/tax percents
(0 = hidden, nothing invented), payment method labels.
Per-apartment `minStay`, fees and cancellation text live in the
apartment object. Demo availability is `availability.blockedOffsets`
(days from today shown as unavailable) — replace via the backend later.

## 14. Connect a future backend

Page code never reads data files directly; it calls services in
**`assets/js/services/`**. Replace their bodies with `fetch()` calls:

| Service | Future endpoint example |
|---|---|
| `ApartmentService.getAll/search/getBySlug` | `GET /api/apartments?…` |
| `LocationService.getBookable` | `GET /api/locations` |
| `AvailabilityService.check` | `GET /api/apartments/:id/availability` |
| `BookingService.create` | `POST /api/bookings` |
| `BookingService.getByReference` | `GET /api/bookings/:reference` |
| Auth (account.js) | `POST /api/auth/login` etc. |
| Payments | Paystack / Flutterwave checkout from booking step 3 |

Designs, filters, calendar and forms stay as they are.

## 15. What is simulated (demo only)

- **Availability** — sample blocked dates, labelled on the calendar.
- **Bookings** — stored in the browser; status "pending"; no payment.
  Try lookup: reference `DEMO-123456`, email `guest@example.com`.
- **Accounts** — profile/login stored in localStorage; **passwords are
  never stored**; not secure authentication.
- **Payments** — method selection UI only; no card details collected.
- **Forgot password** — real: the auth service emails the reset link (see below).
- **Contact / newsletter** — show a demo confirmation.
- **Map** — links open a Google Maps search for Boya Street, behind Item 7, Mabushi. Replace `mapsUrl` in `config.js` with the exact Google Business/place link when available.
- **Reviews** — intentionally empty until genuine reviews are added
  to `data/reviews.js` (then set each apartment's rating/count).

## 16. What fully works on the frontend

Dynamic listings & counts, location autocomplete search, all filters
(location hierarchy, price + slider, type, bedrooms, bathrooms,
guests, amenities, featured/verified/family/pet/offers, date
availability), sorting, filter chips + clear-all, pagination,
apartment details with gallery + lightbox (keyboard/swipe), video
playback on the apartment page, availability calendar with min-stay and price calculation,
3-step booking with validation and price breakdown, booking lookup,
wishlist, profile editing, booking history with
tabs and cancellation, FAQ accordion, share/copy link, toasts,
confirmation modals, filter drawers/panels, apartment-card photo carousels, permanent WhatsApp/Instagram/email/location dock, mobile booking bar,
demo-data reset (Profile page).

## Scalability check

The listing logic was tested against 3, 10, 50, 100 and 500 generated
apartments: search, combined filters, sorting and pagination operate
on the filtered set at every size. To try it yourself, temporarily
generate extra objects in `data/apartments.js` — no other file changes.

## Accessibility & SEO notes

Semantic HTML, breadcrumbs, labels + inline errors on forms, visible
focus states, keyboard-operable lightbox/calendar, reduced-motion
support, lazy-loaded images, unique titles/meta descriptions, Open
Graph tags, canonical placeholders, `sitemap.xml`, `robots.txt`, and
general Schema.org `Apartment` structured data on detail pages
(no VacationRental rich-result eligibility is assumed).

## Editing content (this replaces any earlier instructions about editing JS data files)

| File in `data/` | Controls |
|---|---|
| notice.json | Top notice: `enabled` true/false, text, link, `scroll`, optional `startDate`/`endDate` (YYYY-MM-DD) |
| apartments.json | Listings, prices, photos |
| locations.json | Locations |
| site.json | Phone, email, address, socials, office (`office.show`) |
| amenities.json | Amenities and property types |

Keep the quotes and commas valid: a broken JSON file stops the pages from filling in (the notice alone just hides).
Before launch: replace the placeholder office address, sample notice and demo photos. Compress real photos to WebP, about 1200px wide and under 200 KB.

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
| `sw.js` (`mosphat-v4`) | network-first for HTML/JS/CSS/JSON, `cache: "no-store"` | Deploys appear immediately |
| `sw.js` offline fallback | cached copy of **that exact URL** only | No longer shows the home page (or another page) when a request fails |
| `_headers` | `/*.html` and `/assets/*`: `max-age=0, must-revalidate` | Browsers and the Netlify CDN revalidate, so old JS/CSS is not served for days |
| `assets/js/version.js` | `APP_VERSION` | Check the console (`Mosphat build …`) or `<html data-app-version>` to confirm a tab runs the latest deploy |
| new service worker | reloads the tab once on `controllerchange` | An open tab picks up the new build instead of the old cached one |

When you deploy, bump `APP_VERSION` in `assets/js/version.js` and the
`CACHE_NAME` in `sw.js` together.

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
