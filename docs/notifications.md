# Notifications: WhatsApp + Brevo email + OTP verification

Guests pick **how booking updates reach them** — WhatsApp or email — in
Edit Profile (or at booking step 3). Registration itself asks only for
first name, last name, email and password (twice). Every booking notification
then goes to that one channel. Both channels are wired in code with
**placeholder configuration**: until you set the real values in Netlify,
sends are quiet no-ops and bookings/payments work exactly as before.

## What gets sent, and when

| Event | Trigger | WhatsApp | Email (Brevo) |
|---|---|---|---|
| Verification code (OTP) | Guest taps "Send code" at booking step 3 (ID & verification); once per contact | Template `otp_verification` (name, code, minutes), text fallback | "Your Mosphat verification code" |
| Booking reserved | Booking created (checkout, 20-min hold) | Template `booking_created` | "Mosphat booking … reserved — complete payment" |
| Payment confirmed | Paystack verified (return or webhook, once) | Template `payment_confirmed` | "Payment confirmed — Mosphat booking …" |
| Booking cancelled | Guest/admin cancels | Template `booking_cancelled` | "Mosphat booking … cancelled" |
| Check-in day | Daily 08:00 UTC run, arrival date | Template `checkin_reminder` | "Welcome to Mosphat — check-in from 2:00 PM" |
| Each day of the stay | Daily run, middle days | Template `stay_welcome` | "How is your stay? — Mosphat booking …" |
| Check-out day | Daily run, departure date | Template `checkout_reminder` | "Check-out today by 12:00 PM — thank you for staying" |

Check-in is **2:00 PM** and check-out is **12:00 PM** — stated on the
booking page, apartment pages, My Bookings, the profile current-stay card,
and inside every message.

Every "Message Us" button (header, footer, profile current-stay card,
stay messages) uses the **WhatsApp number set in Admin → Site Settings** —
change it there and every link and owner alert follows. The owner also gets
a short WhatsApp alert per booking event (site-settings number, falling
back to `WHATSAPP_OWNER_PHONE`).

The daily messages run from the scheduled function
`netlify/functions/stay-messages.mjs` (08:00 UTC ≈ 09:00 Abuja). Each
booking/day is claimed in the `stay_notifications` table before sending, so
a guest is never messaged twice for the same day; a failed send releases
the claim and retries the next run.

## OTP verification

`POST /api/otp` (signed-in only):

- `{ action: "request", channel }` — generates a 6-digit code, keeps only
  a hash of it (signed with `OTP_SIGNING_KEY`), expiry **10 minutes**, max
  **5 attempts**, and sends it via Brevo email or WhatsApp per channel.
  The destination is always the account's own email / saved phone — the
  browser never supplies one.
- `{ action: "verify", channel, code }` — checks the code timing-safely;
  on success marks `phone_verified_at` / `email_verified_at` on the profile.

The booking page's ID & verification step is the only place codes are
requested or entered — registration sends none, and Edit Profile shows
verification status only.

If the channel isn't configured yet, requesting a code answers **503** with
a friendly "message us and we'll verify manually" note — the UI shows that
instead of pretending a code is on its way.

## Connect Brevo (email)

1. Brevo account → **SMTP & API → API Keys** → create an API key (a long
   string — treat it like a password, server-side only).
2. **Senders**: add/verify the sender address (Brevo requires a verified
   sender/domain). Use `mosphat@gmail.com` today, or a
   `@mosphat.com.ng` mailbox once created.
3. Netlify → Site settings → Environment variables:
   - `BREVO_API_KEY` = the key (server-side only — never commit it)
   - `BREVO_SENDER_EMAIL` = verified sender (optional; defaults to the site email)
   - `BREVO_SENDER_NAME` = `Mosphat Luxury Apartment` (optional)
4. Redeploy, then check `https://mosphat.com.ng/api/health` → `email.configured: true`.

## Connect WhatsApp sending + templates

Sending needs (see `docs/whatsapp.md` for the webhook side):

- `WHATSAPP_ACCESS_TOKEN` — permanent System User token
- `WHATSAPP_PHONE_NUMBER_ID` — API Setup phone-number ID
- Templates approved in Meta → WhatsApp → Templates. The code sends these
  names (override with env vars if you name yours differently):

  | Env var | Default template | Body variables |
  |---|---|---|
  | `WHATSAPP_TEMPLATE_BOOKING_CREATED` | `booking_created` | name, reference, check-in, check-out, amount |
  | `WHATSAPP_TEMPLATE_PAYMENT_CONFIRMED` | `payment_confirmed` | name, reference, check-in, check-out, amount |
  | `WHATSAPP_TEMPLATE_BOOKING_CANCELLED` | `booking_cancelled` | name, reference, check-in, check-out, amount |
  | `WHATSAPP_TEMPLATE_OTP` | `otp_verification` | name, code, expires-minutes |
  | `WHATSAPP_TEMPLATE_CHECKIN` | `checkin_reminder` | name, reference, check-in, check-out, amount |
  | `WHATSAPP_TEMPLATE_STAY` | `stay_welcome` | name, reference, check-in, check-out, amount |
  | `WHATSAPP_TEMPLATE_CHECKOUT` | `checkout_reminder` | name, reference, check-in, check-out, amount |

  Suggested copy lives in `bookingText()` in
  `netlify/functions/_lib/whatsapp.mjs` — approve templates with the same
  wording (and 2:00 PM / 12:00 PM). Until a template is approved, Meta
  rejects that send and the guest simply gets no message that day; outside
  the 24-hour customer-care window Meta only delivers templates, which is
  why templates are first and plain text is the fallback where Meta allows.

## Set the OTP signing key

- Generate a long random value (`openssl rand -hex 32`) and set
  `OTP_SIGNING_KEY` in Netlify. Verification codes are hashed with it
  before storage; rotating it invalidates outstanding codes (guests just
  request a new one).

## Government ID (format-checked only)

Booking step 3 (ID & verification) asks for exactly **one** of: NIN
(11 digits), Voter's Card VIN (19 alphanumeric chars, or the last-10 form),
or International Passport (letter+digits). The ID is entered fresh on each
booking — never prefilled — and stored only on that booking's record; it is
not saved on the profile, and registration / Edit Profile collect no ID. The browser and server share
`validateGovId()` in `shared/validation.mjs`, with a sample hint per type.
This proves the number is **well-formed**, not that it exists —
confirming against NIMC/INEC/Immigration needs a verification provider
(a later step). Booking ID details are stored on the booking and redacted
from public receipts; only admins see them.

## Phone numbers

One parser (`parsePhoneNumber()` in `shared/validation.mjs`, used by both
browser and server): every country + dial code in the selector; a leading
trunk `0` is stripped where the country uses one (Nigeria `0810…` →
`+234810…`, Ghana, UK…), kept where it's part of the number (Italy).
Numbers are stored E.164 (`+234810…`).
