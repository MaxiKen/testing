# Payments and owner notification

How money moves through the site: Paystack, the webhook, and what the owner and the guest each see.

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
- `paystack-init` also requires a session and only initialises a payment when the booking's `user_id` belongs
  to that session. Paystack needs an email address for every transaction, so the account's optional receipts
  address is used when there is one; otherwise a non-routable placeholder on the account's phone number is sent
  to Paystack only. It is never shown to the guest or used for anything else.
- Booking a stay therefore asks for a password in the payment step — one field, reusing the name and WhatsApp
  number already typed. That number is the account: if it already has one, the password signs the guest in; if
  it does not, the account is created. Wrong password is a real message, not a silent reset.

Password recovery is a WhatsApp code: `POST /api/account {action:"recover-request"}` sends a six-digit code to
the number with Sendchamp, and `{action:"recover-verify", code, password}` sets the new password and signs the
guest in. The email reset link is gone. The request answers the same way whether or not the number has an
account, so the page cannot be used to discover who has signed up.

## Cancelling and editing

- Guests cancel with `POST /api/bookings` and `{ action: "cancel", reference, phone }` (or while signed in,
  where the session is enough). Both must match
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
