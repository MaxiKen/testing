# Mosphat Luxury Apartment — Project Guideline

*The whole project on a few pages: what runs where, which service holds which
key and why, how money, messages and accounts flow, and what is still pending.
Read this first if you are new to the project.*

---

## 1. What this is

The website and booking system for **Mosphat Luxury Apartment**, a short-let
apartment business in Mabushi, Abuja. Guests browse apartments, create an
account, book dates, pay with Paystack, and receive updates by WhatsApp or
email through their stay (check-in 2:00 PM, check-out 12:00 PM). An admin
dashboard manages apartments, bookings, site settings and an activity log.

| Thing | Value |
|---|---|
| Live site (today) | https://mosphat.netlify.app |
| Custom domain (bought, DNS pending) | `mosphat.com.ng` at WhoGoHost — see §5 |
| Code repository | GitHub: `MaxiKen/testing` |
| Hosting | Netlify (site name `mosphat`) |
| Database | Neon Postgres |
| Accounts | Neon Auth |
| Payments | Paystack |
| Guest messages | Meta WhatsApp Cloud API (primary) + Brevo email |
| Photos/videos | Neon Object Storage (S3-compatible) |

---

## 2. The service map — who holds what, and why

Every secret lives in **one place only: Netlify → Site settings → Environment
variables** (names are listed in `.env.example`; real values are never
committed to Git — Netlify's secret scanner will block the deploy if they are).

| Service | What it does here | Keys/config it needs | Where the value is set |
|---|---|---|---|
| **GitHub** | Source code, branches, PR reviews, CI tests | (GitHub login only) | — |
| **Netlify** | Hosts site + API functions, runs builds/deploys, HTTPS, daily message scheduler | All env vars below | Netlify dashboard → Environment variables |
| **WhoGoHost** | Domain registrar + DNS for `mosphat.com.ng` | DNS records (§5) | WhoGoHost client area |
| **Neon Postgres** | All data: bookings, users, settings, activity log | `DATABASE_URL` | Neon dashboard → project → connection string → Netlify env |
| **Neon Auth** | Guest/admin sign-up, sign-in, passwords, sessions | `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` | Neon Auth project settings → Netlify env |
| **Paystack** | Card/bank/USSD payments | `PAYSTACK_SECRET_KEY` | Paystack dashboard → Settings → API keys → Netlify env |
| **Meta WhatsApp** | WhatsApp messages to guests + incoming-message webhook | `WHATSAPP_*` (see §9) | Meta app + Netlify env (must match) |
| **Brevo** | Email notifications + OTP-by-email | `BREVO_API_KEY`, sender | Brevo dashboard → SMTP & API → Netlify env (**live**) |
| **Neon Object Storage** | Apartment photos/videos | `NEON_AWS_*` | Neon storage settings → Netlify env |

**Not secrets, but editable data:** the business WhatsApp number guests see,
the contact email, address and socials live in the **database**
(Admin → Site Settings), not in env vars — change them there and the whole
site updates. See §13.

---

## 3. GitHub — how code reaches the live site

- Repo: `MaxiKen/testing`. The live site is built from **`main`**.
- Work happens on short-lived branches; each change goes through a **Pull
  Request** with checks (unit tests + Netlify header/redirect rules + deploy
  preview). Merge → Netlify automatically builds and publishes `main`.
- `npm test` (unit tests) and `npm run check` (33 repo checks) run in CI.
- A fresh checkout has no `node_modules` — run `npm ci` before building/testing.
- `npm run build` regenerates the browser bundles (`assets/js/bundles/**`)
  and `sitemap.xml`. Netlify runs the same command on every deploy, so
  committed bundles are a convenience, not a requirement — but commit them
  anyway so `git status` stays clean.
- Real configuration values live in Netlify, not in this repo (§18–§19);
  `.env.example` lists the names only.

---

## 4. Netlify — hosting, functions, build

- **Build command:** `npm run build` (see `netlify.toml`). Publish dir is the
  repo root (`.`), functions dir is `netlify/functions`, Node 22, esbuild bundler.
- **API routing:** `/api/*` → Netlify Functions (`netlify.toml` redirects).
  `/api/auth/*` → the `auth` function (proxy to Neon Auth), and
  `/api/whatsapp/webhook` → `whatsapp-webhook` have their own rules *above*
  the generic one — keep that order.
- **Functions** (21 files in `netlify/functions/`): bookings, payments
  (`paystack-init/verify/webhook`), accounts (`auth`, `me`), apartments,
  availability, reviews, locations, media/upload, site-settings,
  admin-stats/users, activity via `_lib/activity.mjs`, newsletter, health,
  `otp`, `whatsapp-webhook`, and the scheduled `stay-messages`.
- **Scheduled function:** `stay-messages.mjs` runs daily at 08:00 UTC
  (≈09:00 Abuja) — welcome/comfort/check-out messages (§15).
- **Health check:** `GET /api/health` shows live flags (no values):
  `postgres.connected`, `auth.configured`, `objectStorage.configured`,
  `whatsapp.webhookConfigured` / `messagingConfigured`, `email.configured`.
  This is the fastest way to see what is switched on.
- **Deploy logs:** Netlify dashboard → Deploys → click a deploy. If a deploy
  fails in ~13 seconds with no build output, it is almost always the secret
  scanner (§19), not the build.

---

## 5. Domain & DNS — `mosphat.com.ng` (WhoGoHost)

The domain is registered at **WhoGoHost** but DNS is not pointed at Netlify
yet, so the site currently lives on the `netlify.app` address. Canonical/OG/
sitemap URLs in the code already use `mosphat.com.ng`. To go live:

1. **Netlify** → Site settings → Domain management → add `mosphat.com.ng`
   (+ `www`), make the root domain primary. HTTPS certificate is automatic.
2. **WhoGoHost** (client area → Domains → Manage DNS; nameservers must be
   `nsa.whogohost.com` + `nsb.whogohost.com`):
   - `@` **A** → `75.2.60.5` (the only apex A record)
   - `www` **CNAME** → `mosphat.netlify.app`
   - Delete any other A records and **all AAAA records** (Netlify has no IPv6;
     leftovers break the certificate). Keep MX/TXT records. Disable DNSSEC if on.
3. Wait for propagation (can take hours), then confirm HTTPS works.
4. **After it's live, update these external callbacks to the new domain:**
   - Meta WhatsApp webhook Callback URL →
     `https://mosphat.com.ng/api/whatsapp/webhook` (same verify token; re-verify)
   - Paystack webhook URL (Settings → API keys & webhooks)
   - Neon Auth redirect/allowed URLs if prompted
   - Optional: create the `hello@mosphat.com.ng` mailbox at WhoGoHost, then
     point the public contact email + Brevo sender at it.

Full step-by-step with troubleshooting: `docs/custom-domain.md`.

---

## 6. Neon Postgres — the database

- Connection string goes in Netlify env as **`DATABASE_URL`** (pooled string).
  Read by `getDatabaseUrl()` in `netlify/functions/_lib/env.mjs`.
- Tables are **auto-created by the code** (`CREATE TABLE IF NOT EXISTS` +
  additive `ADD COLUMN IF NOT EXISTS` migrations) the first time each feature
  runs — there is no migration tool to run by hand.

| Table | Holds | Created by |
|---|---|---|
| `bookings` | Every reservation: guest, dates, amount, status, Paystack ref, the one government ID shown (`guest_id_type/number`, admin-only) | `bookings.mjs` |
| `user_profiles` | One row per account: name, phone (E.164), country, notification preference (`whatsapp`/`email`), `phone_verified_at`/`email_verified_at`, role | `_lib/auth.mjs` |
| `otp_challenges` | Verification codes — **only a hash** of each code, expiry, attempts | `otp.mjs` |
| `stay_notifications` | One row per booking/day/message already sent (dedupe for the daily scheduler) | `_lib/notifications.mjs` |
| `site_settings` | The admin-editable settings JSON (WhatsApp number, email, address, socials, promo, default notification channel) — §13 | `site-settings.mjs` |
| `apartments` | Apartment listings (JSON `data` column + price/guests columns) | `apartments.mjs` |
| `activity_log` | Everything that happened (bookings, logins, webhook events…) for Admin → Activity | `_lib/activity.mjs` |
| `reviews`, `locations`, `newsletter_subscribers` | Site content/features | respective functions |

---

## 7. Neon Auth — accounts & sessions

- Guest/admin accounts (sign-up, sign-in, password reset) are handled by
  **Neon Auth**; our `auth.mjs` function is a thin proxy in front of it
  (`/api/auth/*` → Neon Auth), adding rate-limiting and cross-site checks.
- Env vars: **`NEON_AUTH_BASE_URL`** (Neon Auth endpoint URL) and
  **`NEON_AUTH_JWKS_URL`** (its public keys URL, used to verify session JWTs).
  Both from the Neon Auth project settings.
- On first sign-in the server creates the matching `user_profiles` row
  (`getOrCreateProfile`). The **first** account whose email is listed in
  **`ADMIN_EMAILS`** (comma-separated, authoritative) gets the admin role;
  there is also a bootstrap admin path in `_lib/auth.mjs`.
- Passwords are never stored by us — Neon Auth owns them. Profile edits
  (name/phone/ID/preference) go through our `me.mjs` (`GET/PATCH /api/me`).

---

## 8. Paystack — payments

- Env var: **`PAYSTACK_SECRET_KEY`** (Paystack dashboard → Settings → API
  keys). Server-side only; tests use short fakes. Never expose it in the
  browser.
- Flow: `paystack-init` initializes a transaction → guest pays on Paystack →
  `paystack-verify` (return URL) and/or `paystack-webhook` (server-to-server,
  HMAC-verified) mark the booking `confirmed` **once** and send the payment
  confirmation notification.
- Prices are always taken from the apartment row on the server, never from
  the browser. Unpaid bookings hold their nights for 20 minutes
  (`expires_at`) so two guests can't pay for the same night.
- Webhook URL to set in Paystack (after §5): `https://mosphat.com.ng/api/paystack-webhook`
  (today: the same path on `mosphat.netlify.app`).

---

## 9. Meta WhatsApp — messages & webhook

Two separate halves, both configured in the **Meta app** (developers.facebook.com)
and mirrored into Netlify env vars:

**Receiving (webhook)** — Meta calls our site when a guest messages the
business number:

| Env var | What it is | Where to get it |
|---|---|---|
| `SENDCHAMP_SMS_SENDER` | Optional approved SMS Sender ID (default "Sendchamp" works before one is approved) | Sendchamp dashboard |
| `WHATSAPP_APP_SECRET` | Signs webhook POSTs (`X-Hub-Signature-256`) so we can trust they really came from Meta | Meta app → Settings → Basic → App secret |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Optional: the WhatsApp Business account (WABA) ID | Meta Business Settings |

Callback URL in Meta: `https://mosphat.com.ng/api/whatsapp/webhook`
(the same path works on the `netlify.app` host too; token unchanged).
Subscribe to the `messages` field. Incoming events are logged to the
activity log.

**Sending (cloud API)** — needs, in addition:

| Env var | What it is | Where to get it |
|---|---|---|
| `SENDCHAMP_API_KEY` | Sendchamp dashboard → Settings → API keys (server-side only) | Sendchamp dashboard |
| `SENDCHAMP_WHATSAPP_SENDER` | The business number activated on Sendchamp, digits only | Sendchamp dashboard |
| `SENDCHAMP_TEMPLATE_OTP` | The **UUID** of the approved Authentication template | Sendchamp dashboard → Templates |
| `ADMIN_PHONES` | The owner's own number, so it becomes an admin account on first sign-in | We choose it |
| `WHATSAPP_GRAPH_API_VERSION` | Optional Graph API version (default `v23.0`) | — |
| `WHATSAPP_TEMPLATE_*` | Names of approved message templates (below) | Meta → WhatsApp → Message templates |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Booking template language (default `en_US`). The OTP template is always `en_US` | — |
| `WHATSAPP_OWNER_PHONE` | Optional fallback number for owner alert copies (the Site Settings number wins — §13) | — |

**Templates** (Meta only delivers pre-approved templates outside the 24-hour
reply window). Body variables in order: name, reference, check-in, check-out,
amount — except OTP, which is Meta's Authentication copy-code template:
fixed body "{{1}} is your verification code." and the server sends the code
as both the body parameter and the Copy code button parameter:

`booking_created` · `payment_confirmed` · `booking_cancelled` ·
`otp` · `checkin_reminder` · `stay_welcome` · `checkout_reminder`

Template names can be overridden per env var (`WHATSAPP_TEMPLATE_BOOKING_CREATED`,
`_PAYMENT_CONFIRMED`, `_BOOKING_CANCELLED`, `_OTP`, `_CHECKIN`, `_STAY`,
`_CHECKOUT`). Until token + phone ID are set, sending is a safe no-op
(`messagingConfigured: false` on `/api/health`). Setup + troubleshooting:
`docs/notifications.md`.

---

## 10. Brevo — email (live)

- Env vars: **`BREVO_API_KEY`** (Brevo → SMTP & API → API Keys),
  **`BREVO_SENDER_EMAIL`** (must be a *verified sender* in Brevo; defaults to
  the published site email), **`BREVO_SENDER_NAME`** (optional).
- Used for email-channel guests: booking/payment/stay emails identical in
  content to the WhatsApp versions, plus OTP-by-email.
- **Status: connected.** `BREVO_API_KEY` is set in Netlify (never in the
  repo) and `/api/health` shows `email.configured: true`. Email sends
  still need the sender verified in Brevo; with no key set they are quiet
  no-ops. Guests default to WhatsApp. Steps: `docs/notifications.md`.

## 11. OTP signing key

- Env var **`OTP_SIGNING_KEY`**: any long random value
  (`openssl rand -hex 32`). Verification codes are hashed with it before
  storage in the `otp_challenges` table. If unset, the database URL is used
  as fallback — set the real thing for the live site.
- Keep comments in `netlify/functions/_lib/env.mjs` brief and factual:
  a longer explanatory comment there blocked deploys in PR #105 (§19).
  Put explanations in `otp.mjs` / `docs/notifications.md` instead.

---

## 12. Neon Object Storage — photos & videos

- Env vars: `NEON_AWS_ACCESS_KEY_ID`, `NEON_AWS_SECRET_ACCESS_KEY`,
  `NEON_AWS_REGION`, `NEON_AWS_ENDPOINT_URL_S3`, `NEON_STORAGE_BUCKET`
  (default `uploads`). The code also accepts plain `AWS_*` names locally.
  From Neon project → Storage settings.
- Used by Admin media uploads (`upload.mjs`, `media.mjs`). The site's own
  photos are referenced from the apartment records.

---

## 13. Site Settings (in the database, not env vars)

Admin → Site Settings edits one JSON row (`site_settings`, id `default`):
business **WhatsApp number**, phone, email, address, Instagram, promo banner.
`GET /api/site-settings` is public; writes are admin-only.

Why this matters: **every "Message Us" button** (header, footer, profile
current-stay card) and the owner alert copy on booking notifications use the
WhatsApp number from here. Change it in Admin and every link follows — there
is no hard-coded number to hunt down. Fallback display values live in
`assets/js/config.js` / `data/site.json` for first paint.

---

## 14. How a booking flows, end to end

1. Four steps: (1) Your stay — apartment + dates (check-in **2:00 PM**,
   check-out **12:00 PM**, stated on the page); (2) Guest details — first/last
   name only, read-only from the profile when signed in (changes go through
   Edit Profile); (3) ID & verification — one government ID (NIN / voter's
   card / passport, format-checked), notification channel (WhatsApp/email),
   contact details and the 6-digit OTP confirmation; (4) Review & payment.
   Finished step headings are clickable to go back.
2. An account is required to pay: if the guest isn't signed in, the booking
   form creates the Neon Auth account at payment from the step-3 email (or
   signs them in), then saves phone/preference to their profile. The ID is
   stored ONLY on the booking row — never on the profile — and each booking
   row is the permanent record of exactly what was entered at booking time.
3. Server validates everything with the *same* shared rules the form uses
   (`shared/validation.mjs`), prices from the apartment row, checks
   blocked/booked nights, creates the booking (`pending`, 20-minute hold),
   and sends the "reserved — please pay" notification on the guest's channel.
4. Guest pays on Paystack → verify/webhook confirm the booking →
   "payment confirmed" notification with dates/times/amount.
5. Daily scheduler (§15) sends check-in-day, during-stay and check-out
   messages. The guest's Profile shows a present-stay card with a live
   countdown to check-out (and Message Us).
6. Every step writes to the activity log (Admin → Activity).

**Phone numbers:** one parser (`parsePhoneNumber`) is shared by browser and
server. `08103346220` (NG), `+234 810…`, and national-with-country-selected
all normalize to E.164 (`+2348103346220`); trunk `0` is stripped where the
country uses one and kept where it's part of the number (Italy).
**Government ID:** format checks only (NIN = 11 digits; VIN = 19 chars or
last-10; passport = letter+digits mix) — verifying against NIMC/INEC/
Immigration would need a provider later.

---

## 15. Notifications & OTP — the messaging rules

- Each guest has ONE preferred channel (`user_profiles.notification_preference`:
  `whatsapp` | `email`), chosen in Edit Profile — starting from the admin
  default in Site Settings → Booking messages (`defaultNotificationChannel`;
  WhatsApp is recommended there because email can land in spam/junk) — and
  also settable at booking step 3 (saved back to the profile). Registration
  collects first/last name, password (twice) and at least one contact —
  email and/or WhatsApp number — with no code at signup (phone-only
  accounts get a placeholder account email the guest never sees). The
  profile page shows how much of the record is filled in. Guests can sign
  in with email + password, phone + password, or a WhatsApp code, and
  recover a forgotten password by email link or WhatsApp code (Neon phone
  page ("Forgot your password?"), delivered to WhatsApp by Sendchamp — setup
  steps in `docs/notifications.md`). Contact verification
  happens at booking step 3 / first recovery, once per contact: changing
  the phone number itself re-opens phone verification.
- Routing lives in `netlify/functions/_lib/notifications.mjs`: events →
  WhatsApp templates first (plain text fallback) or Brevo email, whichever
  channel the guest picked. Owner alert copies go to the Site Settings number.
- Events: `booking_created`, `payment_confirmed`, `booking_cancelled`, OTP,
  and stay lifecycle (`check_in` on arrival day, `stay` each middle day,
  `check_out` on departure day) from the daily scheduled function
  `stay-messages.mjs`. Each message is claimed in `stay_notifications` before
  sending, so nobody is messaged twice for the same day; failures release the
  claim and retry next run.
- **OTP** (`POST /api/otp`, signed-in only): request → 6-digit code sent to
  the account's own email/phone on the chosen channel; verify → marks
  `phone_verified_at`/`email_verified_at`. 10-minute expiry, 5 attempts.
  While a channel isn't configured it answers 503 honestly ("message us and
  we'll verify manually") instead of pretending.

---

## 16. Frontend map

- Plain HTML pages in `pages/` + `index.html`; JS in `assets/js/` bundled by
  `scripts/build-js.mjs` into `assets/js/bundles/` (page bundles + shared chunks).
- `assets/js/config.js` holds display defaults, then live-refreshes from
  `/api/site-settings` (single CONFIG object, updated in place).
- Key page scripts: `account.js` (login/register/profile/edit-profile/
  my-bookings/wishlist), `booking.js` (3-step booking + success),
  `admin.js` (dashboard), `apartment-details.js` (check-in/out times shown).
- Shared form pieces: `components/phone-input.js` (country+phone, gov ID),
  `components/header.js`/`footer.js`/`social-dock.js` (Message Us links),
  all reading the Site Settings WhatsApp number.
- Tests: `tests/` (`npm test`), repo hygiene checks (`npm run check`),
  a11y label checks included. CI runs both on every PR.

---

## 17. Local development

```bash
npm ci                      # install (fresh checkouts have no node_modules)
cp .env.example .env.local  # fill with your own dev values (never committed)
npx netlify dev             # serves site + functions at the local URL
npm test                    # unit tests
npm run check               # repo checks (33)
npm run build               # rebuild bundles + sitemap
```

`netlify dev` (not a plain static server) is required so `/api/*` functions run.

---

## 18. Env var master list

Real values: **Netlify dashboard only** (`.env.local` for local dev). The
repo carries names only, in `.env.example`.

| Env var | Service | Why / used by | Required for |
|---|---|---|---|
| `DATABASE_URL` | Neon Postgres | All data access (`_lib/env.mjs getDatabaseUrl`) | Everything |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` | Neon Auth | Account proxy + session verification (`auth.mjs`, `_lib/auth.mjs`) | Sign-in/up |
| `ADMIN_EMAILS` | — | Comma-separated admin emails (bootstrap role) | Admin access |
| `PAYSTACK_SECRET_KEY` | Paystack | Init/verify/webhook signing (`paystack-*.mjs`) | Payments |
| `SENDCHAMP_TEMPLATE_OTP` | Sendchamp | The approved template used for every code | **pending** |
| `ADMIN_PHONES` | We choose | Makes the owner's number an admin | **pending** |
| `WHATSAPP_APP_SECRET` | Meta | Webhook signature check | Webhook trust |
| `SENDCHAMP_API_KEY` | Sendchamp | Sending codes and booking messages, WhatsApp number check | Sending (**pending**) |
| `SENDCHAMP_WHATSAPP_SENDER` | Sendchamp | Which business number sends | Sending (**pending**) |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Meta | Optional WABA id | Optional |
| `WHATSAPP_GRAPH_API_VERSION` | Meta | Optional API version override | Optional |
| `WHATSAPP_TEMPLATE_*` (7) | Meta | Approved template names | Sending (**pending approval**) |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Meta | Template language (`en_US`) | Optional |
| `WHATSAPP_OWNER_PHONE` | Meta | Fallback owner-alert number | Optional (Site Settings wins) |
| `BREVO_API_KEY` | Brevo | Email sending + OTP-by-email | Email (**live**) |
| `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | Brevo | Verified sender identity | Email |
| `OTP_SIGNING_KEY` | — | Hashes OTP codes before storage (`getOtpKey`) | OTP signing |
| `NEON_AWS_ACCESS_KEY_ID`, `NEON_AWS_SECRET_ACCESS_KEY`, `NEON_AWS_REGION`, `NEON_AWS_ENDPOINT_URL_S3`, `NEON_STORAGE_BUCKET` | Neon Storage | Media uploads (`upload.mjs`) | Photos/videos |

---

## 19. Security rules (learned the hard way)

1. **Real credential values never go in Git** — not in docs, tests, comments
   or code; placeholders only. If one ever lands in the repo, rotate it
   everywhere it was used and remove it (this happened to the WhatsApp
   verify token once; Netlify blocked the deploy until it was gone).
2. **If a deploy fails in ~13 seconds** while the local build passes, open
   the deploy log and look for a scanning result — Netlify's content
   scanner rejected something in the files. Fix the flagged wording or
   value, then redeploy.
3. **Keep `_lib/env.mjs` comments terse.** In PR #105 a longer explanatory
   comment there blocked every deploy until reworded; the code itself was
   fine. Put explanations in docs instead.
4. Test fixtures use short obvious fakes (`"testkey"`, `"badkey"`) and pass.
5. **Server-only values** (payment keys, tokens) are read only inside
   functions; the browser only sees public settings and its own session.

---

## 20. Status — what's live vs pending

**Live today:** site on `mosphat.netlify.app` · Neon DB/Auth/Storage ·
Paystack payments · WhatsApp webhook (receiving/logging) · booking/payment
notification code (WhatsApp channel ready, templates pending approval) ·
OTP endpoints · daily stay-message scheduler (sends once templates exist) ·
profile present-stay card · activity log · admin dashboard.

**Pending (owner actions):**
1. Point `mosphat.com.ng` DNS to Netlify (§5), then move Meta/Paystack
   callbacks to the new domain.
2. WhatsApp sending: permanent access token + phone number ID in Netlify and
   the 7 templates approved in Meta (§9) — then `messagingConfigured: true`.
   Neon phone plugin: enable Phone Authentication + the `send.otp` webhook
   in the Sendchamp dashboard — step-by-step in `docs/notifications.md`.
3. Brevo: confirm the sender address is verified in Brevo (§10), or sends
   will be rejected.
4. Set `OTP_SIGNING_KEY` in Netlify (§11).
5. Optional: create `hello@mosphat.com.ng` mailbox; switch public email +
   Brevo sender to it.
6. Optional/later: rewrite `pages/cancellation-policy.html` (still has
   placeholder text) before Meta app review; verify government IDs against
   NIMC/INEC/Immigration via a provider.

**Deep-dive docs:** `docs/notifications.md` (accounts, codes, Sendchamp)
(Brevo/OTP/templates) · `docs/custom-domain.md` (domain go-live) ·
`docs/payments.md`, `docs/activity-log.md`, `docs/caching-and-updates.md`,
`docs/reliability.md`, `docs/home-page.md`, `docs/install-as-app.md`.
