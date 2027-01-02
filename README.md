# Mosphat Luxury Apartment

A shortlet apartment website for **Mosphat Luxury Apartment, Boya Street, behind
Item 7, Mabushi, Abuja**: HTML5, CSS3 and vanilla JavaScript in the browser,
Netlify Functions on the server, Neon Postgres for the data.

There is no framework and no build step you have to remember: the files in this
repository are the files the browser receives. Two of them are generated (see
[Generated files](#generated-files)) and committed.

| | |
|---|---|
| Phone / WhatsApp | **0810 007 2678** |
| Instagram | **@mosphatluxuryapartment** |
| Address | Boya Street, behind Item 7, Mabushi, Abuja, FCT, Nigeria |
| Site | https://mosphat.com.ng |

## Quick start

```bash
npm install          # function dependencies + the test runner's jsdom + esbuild
cp .env.example .env.local   # fill in DATABASE_URL at minimum
npm start            # npx netlify dev → http://localhost:8888, /api/* works
npm test             # the whole suite (about 10 seconds)
npm run check        # static checks only: links, icons, headers, a11y, bundles
```

A plain static file server is not enough: the pages load, but every
data-driven one shows its "could not load" state because `/api/*` does not exist.

## How the site is put together

```
index.html, pages/*.html      real HTML documents, one per route
assets/css/site.css           generated from assets/css/*.css
assets/js/app.js              the shell: header, footer, router, session
assets/js/pages/*.js          one script per page
assets/js/components/         header, footer, cards, calendar, modal, toasts…
assets/js/services/           availability, session, API client, browser storage
assets/js/bundles/               generated bundles (this is what pages load)
assets/js/utils/              formatting, dates, validation glue, bounded fetch
shared/validation.mjs         the rules the browser AND the functions use
data/                         site.json, amenities.json, notice.json
netlify/functions/            /api/* handlers + _lib (auth, dates, env, guard, validate)
tests/                        the committed test suite
scripts/                      build-css, build-js, build-sitemap
docs/                         the long explanations
```

### One copy of every page

Every route is a real HTML document that works on a cold load, for crawlers and
for social previews. The router (`assets/js/components/router.js`) does not keep
a second copy: on navigation it fetches the same file, swaps `<main>`, syncs the
title/meta/canonical and re-imports that page's script. A page change means one
HTML file plus one page script — never two places.

### The server owns the facts

| The page asks | Endpoint |
|---|---|
| Listings, one apartment | `GET /api/apartments` |
| Free/blocked nights (one, or up to 40 at once) | `GET /api/availability` |
| Book, look up, cancel | `GET`/`POST /api/bookings` |
| Who is signed in | `GET /api/me` |
| Start / confirm a payment | `POST /api/paystack/init`, `GET /api/paystack/verify`, the signed webhook |
| Account: sign in, create, recover, sign out | `POST /api/account` (phone + password; every message goes to the number that IS the account) |
| WhatsApp/SMS codes and notifications | server-side only, via Sendchamp ([docs/notifications.md](docs/notifications.md)) |
| Sign in, register, reset a password | `/api/auth/*` (Neon Auth) |
| Published reviews | `GET /api/reviews` |
| Newsletter, uploads | `POST /api/newsletter`, `POST /api/upload`, `GET /api/media` |
| Activity log (admin only to read) | `POST`/`GET`/`DELETE /api/activity` |

Availability, prices and "is this night free" are decided **on the server** and
the calendar only displays the answer. A failed check is shown as "we could not
check availability", never as a free night.

### Bookings hold their nights

An unpaid booking keeps its nights for **20 minutes** (`HOLD_MINUTES` in
`netlify/functions/bookings.mjs`). Without that hold, two guests could start
paying for the same night and the second payment would confirm a booking that
overlaps the first. Paying or cancelling releases the hold; an abandoned one
simply expires. The predicate lives in one exported constant (`TAKES_NIGHTS`)
that both the booking endpoint and the availability query use.

## Editing content

| Where | What |
|---|---|
| **Admin panel** (`/pages/admin.html`) | Apartments, prices, photos, videos, blocked nights, reviews, users, site settings, the **Activity Log** (who signed in, what they searched, which apartment they opened, who paid — with filters and CSV export) |
| `data/site.json` | Defaults for phone, email, address, socials, navigation (Admin's Site Settings win) |
| `data/amenities.json` | The amenity list and property types |
| `data/notice.json` | The top notice bar |
| `assets/css/variables.css` | Colours, fonts, spacing, radii, shadows, z-index |
| `assets/js/config.js` | Business name, currency, page size, booking defaults |

### Who visited, and what they did

The **Activity Log** tab records one row per event — sign-in, search, apartment
view, booking, payment, cancellation — with **date and time, user, activity type
and activity**. Guests count too: an anonymous visitor who searched is a lead,
and the row says so. Rows are written server-side from the session (the browser
never names a user), identical events within two seconds are collapsed, and a
failed write never breaks the page or the payment it came from. Reading the log
is admin-only, and an unauthenticated request is refused before the database is
touched. See [docs/activity-log.md](docs/activity-log.md).

Blog-length explanations live in `docs/`:
[payments](docs/payments.md) · [caching and updates](docs/caching-and-updates.md) ·
[reliability](docs/reliability.md) · [the home page](docs/home-page.md) ·
[install as an app](docs/install-as-app.md) ·
[the activity log](docs/activity-log.md) ·
[Accounts & notifications](docs/notifications.md) ·
[notifications, Brevo email and OTP](docs/notifications.md) ·
[custom domain](docs/custom-domain.md).

**Start here:** [guideline.md](guideline.md) — the whole project in one file:
every service (GitHub, Netlify, Neon, Paystack, Meta, Brevo, WhoGoHost), which
keys go where and why, how bookings/payments/messages flow, and what's pending.

## Generated files

Three things are built and committed, so a plain checkout (and any host that
runs nothing) works. Netlify also runs `npm run build` on every deploy, which
means a deploy can never ship a stale copy:

| Generated | From | Rebuild |
|---|---|---|
| `assets/css/site.css` | the 21 files in `assets/css/`, in a fixed order | `npm run build:css` |
| `assets/js/bundles/**` | `assets/js/app.js` + `assets/js/pages/*.js` | `npm run build:js` |
| `sitemap.xml` | the pages that exist, minus noindex/private ones | `npm run build:sitemap` |

`npm run build` does all three. **`npm test` fails if any of them is stale**, so
forget to rebuild and CI will say so with the file names.

Why the JavaScript is bundled: a cold load used to be 26 module requests. It is
now one entry per page plus shared chunks — on the home page that is 126 KB over
32 requests becoming 66 KB over 16. Code splitting is what keeps it correct: the
shell and the page script share `config.js`, the apartment cache and the event
bus, and separate bundles would have given them two of each.

## Testing

```bash
npm test                                   # everything
node --test tests/a11y.test.mjs            # one file
```

| File | Covers |
|---|---|
| `tests/dates.test.mjs` | Abuja "today", nights, the half-open night interval |
| `tests/availability-service.test.mjs` | caching, de-duplication, and failure never meaning "free" |
| `tests/session-service.test.mjs` | who is signed in comes from the server; 401 is a sign-out, a 500 is not |
| `tests/guard.test.mjs` | rate limits and the cross-site write guard |
| `tests/validation.test.mjs` | shared rules, and the "both sides use the same predicate" checks |
| `tests/media.test.mjs` | media keys and Range parsing |
| `tests/ui.test.mjs` | the toast stack and the dialog's focus trap |
| `tests/storage.test.mjs` | the wishlist, and the rename of the old demo keys |
| `tests/site.test.mjs` | every page's head, every link, the 404 rule, headers, imports, parsing |
| `tests/a11y.test.mjs` | skip links, heading order, labels, alt text, WCAG contrast of the palette |
| `tests/bundle.test.mjs` | the built shell actually boots and paints the header |
| `tests/build.test.mjs` | generated files match their sources |

CI (`.github/workflows/ci.yml`) runs `npm run check` and `npm test` on every push
and pull request.

## Deploy checklist

**Environment variables** (Netlify → Site settings → Environment variables; the
same names in `.env.local`): `DATABASE_URL`, `NEON_AUTH_BASE_URL`,
`NEON_AUTH_JWKS_URL`, `PAYSTACK_SECRET_KEY`, `ADMIN_EMAILS`,
`NEON_AWS_ACCESS_KEY_ID`, `NEON_AWS_SECRET_ACCESS_KEY`, `NEON_AWS_REGION`,
`NEON_AWS_BUCKET`, and — only when WhatsApp notifications are switched on —
`SENDCHAMP_API_KEY`, `SENDCHAMP_WHATSAPP_SENDER` and the
`SENDCHAMP_TEMPLATE_*` codes ([docs/notifications.md](docs/notifications.md)).

**Before the first deploy**

1. `npm install && npm test` — green.
2. Confirm the domain in canonical URLs, `og:url`, `sitemap.xml`, `robots.txt`
   and `assets/js/config.js`.
3. Confirm the contact email shown in Admin → Site Settings (live value today:
   `mosphat@gmail.com`) is a real, monitored mailbox. Once a
   `hello@mosphat.com.ng` mailbox exists (see docs/custom-domain.md Step 6),
   switch Admin → Site Settings to it.
4. `ADMIN_EMAILS` includes the owner.

**Netlify**

5. Build command: **`npm run build`**, publish directory **`.`**, functions
   **`netlify/functions`** — all three are in `netlify.toml`, so there is nothing
   to type; just check Netlify picked them up.
6. Paystack → Webhook URL: `https://mosphat.com.ng/api/paystack/webhook`.
7. WhatsApp (Meta) → Callback URL: `https://mosphat.com.ng/api/whatsapp/webhook`
   (domain connected per [docs/custom-domain.md](docs/custom-domain.md); the same path on
   `mosphat.netlify.app` also answers as a fallback),
   Env vars and template codes per [docs/notifications.md](docs/notifications.md). Optional
   until the Meta app is ready — bookings work without it.
8. HTTPS is automatic; the HSTS header comes from `_headers`.

**Every deploy**

8. Bump `APP_VERSION` in `assets/js/version.js` and `CACHE_NAME` in `sw.js`.
9. `npm run build` if you touched CSS/JS/page scripts, then push.
10. Smoke-check in a private window: home, listing, one apartment (the calendar
    shows the server's blocked nights), sign in, a booking, `/this-does-not-exist`
    (our 404 with a 404 status), and the share preview (1200×630).

## Troubleshooting

| Symptom | Cause |
|---|---|
| Every page says "could not load" | `/api/*` is not running — use `npm start`, not a static server |
| `DATABASE_URL is not configured.` | the function has no database; set it in `.env.local` / Netlify |
| `npm test` says a generated file is stale | `npm run build` and commit the result |
| An old version keeps appearing | bump `CACHE_NAME` in `sw.js`; `/sw.js` is served `no-cache` |
| The site looks unstyled | `assets/css/site.css` was not rebuilt after editing `assets/css/*.css` |
| Fonts flash or never arrive | the font stylesheet is loaded non-blocking by `assets/js/fonts.js`; check that script is served |

## Design notes

Ivory and terracotta palette, Manrope with Instrument Serif accents, an
editorial masthead, an oversized home headline with a three-photo collage, and
alternating borderless apartment rows. The layout is driven by the live
inventory — adding or removing an apartment never needs an HTML edit.
