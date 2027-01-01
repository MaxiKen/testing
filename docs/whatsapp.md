# WhatsApp notifications (Meta WhatsApp Business Cloud API)

How guests and the owner get WhatsApp messages automatically when a booking
is made, when checkout payment is confirmed, and when a booking is cancelled
— instead of relying on the guest remembering to tap the `wa.me` “Quick
notify” button. The chat buttons on the site are unchanged; this is the
automated side behind them.

## Paste these two values into Meta

In **Meta for Developers → your app → WhatsApp → Configuration → Webhook**:

| Field in Meta | Paste this |
|---|---|
| **Callback URL** | `https://mosphat.com.ng/api/whatsapp/webhook` |
| **Verify token** | `PASTE_YOUR_VERIFY_TOKEN_HERE` |

`mosphat.com.ng` is the site's domain and is live over HTTPS (see
`docs/custom-domain.md` for the WhoGoHost DNS + Netlify steps), so Meta
uses the `.com.ng` callback above (Verify and save). The identical path on
the Netlify domain (`https://mosphat.netlify.app/api/whatsapp/webhook`)
also answers with the same token as a fallback.

The verify token only works if the **same token** is also set on the server
as `WHATSAPP_VERIFY_TOKEN` in Netlify (Step 2 below). Meta sends it back on
the verification call and compares it; the server code lives in
`netlify/functions/whatsapp-webhook.mjs` and answers the `hub.challenge`
only on an exact match.

The verify token itself is **never written in this repo** — Netlify
publishes this site from the repo root and its secret scanner blocks any
deploy whose output contains the `WHATSAPP_VERIFY_TOKEN` env value, so the
real token is shared with the owner privately (chat) and pasted only into
Meta and Netlify. To rotate it, generate a new one
(`openssl rand -hex 24`, prefixed however you like), change it in both
places, redeploy, and click **Verify and save** again.

## What sends, and when

| Event in the site | WhatsApp message to the guest | Template |
|---|---|---|
| Booking created at checkout (`POST /api/bookings`) | “Booking reserved — please complete payment” with reference, dates, amount to pay | `booking_created` |
| Payment confirmed (Paystack verify **or** signed webhook, first time only) | “Payment confirmed” with reference, dates, amount paid | `payment_confirmed` |
| Booking cancelled by the guest, or by an admin in Admin → Bookings | “Booking cancelled” with reference and dates | `booking_cancelled` |

Replies guests send to the business number, and delivery failures, arrive
back at the same webhook and are written to **Admin → Activity log** as
**WhatsApp message** events.

Two Meta rules shape the code:

1. **Free-form text is only allowed for 24 hours** after the guest messages
   you first. Booking and payment messages are business-initiated, so they
   must use a pre-approved **template** (Step 5). If a template name is
   removed from the environment, the code falls back to plain text, which
   Meta will only deliver inside that 24-hour window.
2. **A template message costs money** (priced per message, by country and
   category — these are Utility templates). There is no per-message charge
   for a guest replying inside the window.

A WhatsApp failure never fails a booking or a payment: if Meta is down, the
token is missing, or the guest gave no phone number, the booking still
succeeds and the failure is only logged. That also means messages are
best-effort — the receipt page and the Activity log remain the record.

## Step 1 — Deploy this code first

The webhook URL answers only after this code is deployed. Merge/push, wait
for the Netlify deploy to go green, then continue. Verifying in Meta before
the deploy finishes returns errors.

## Step 2 — Set the environment variables in Netlify

**Netlify → Site settings → Environment variables** (same names as
`.env.example`). Nothing WhatsApp-related is committed with a value.

| Variable | Where to get it | Needed for |
|---|---|---|
| `WHATSAPP_VERIFY_TOKEN` | The token in the table at the top of this doc | Meta’s webhook verification handshake |
| `WHATSAPP_APP_SECRET` | Meta app → **Settings → Basic → App secret** | Checking the signature on every webhook POST |
| `WHATSAPP_ACCESS_TOKEN` | A **permanent** System User token (below) | Sending messages. The sample token in Meta’s API Setup panel expires in about 24 hours — verification will pass with it, then sending quietly stops |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → **API Setup → Phone number ID** (the long ID, not the phone number itself) | Sending messages |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | WhatsApp → API Setup → WhatsApp Business account ID | Reference/info |
| `WHATSAPP_TEMPLATE_BOOKING_CREATED` | Only if your template has a different name (defaults shown in Step 5) | Booking message |
| `WHATSAPP_TEMPLATE_PAYMENT_CONFIRMED` | Only if renamed | Payment message |
| `WHATSAPP_TEMPLATE_BOOKING_CANCELLED` | Only if renamed | Cancellation message |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Only if booking templates are approved in a language other than `en_US`. Does not affect the OTP template, which is always sent as `en_US` | Sending |
| `WHATSAPP_OWNER_PHONE` | Optional: a personal mobile in international format (e.g. `+234…`) | Also sends a short plain-text alert to the owner on every event |
| `WHATSAPP_GRAPH_API_VERSION` | Optional version bump (default `v23.0`) | Sending |

**Permanent token:** Meta Business Settings → **Users → System users** →
add a system user → **Generate New Token** with the `whatsapp_business_messaging`
permission (and `whatsapp_business_management` if shown) for the app. That
token does not expire on its own. Never put it in the browser, in git, or in
this doc.

## Step 3 — Connect the business number

Meta app → **WhatsApp → API Setup**:

- If you use the existing `0810 007 2678` line: a number can be in the
  WhatsApp Business **app** *or* the Cloud API, not both. Registering it
  here removes it from the app on the phone — do this deliberately, and keep
  the SIM/OTP access, because it is also the number guests see on the site.
- If you would rather keep the phone exactly as it is, register a **separate
  number** for automated messages and nothing on the site changes.

On the test setup Meta gives you a sender number and a list of up to five
test recipient numbers you may message; real sending needs the number
verified (display name “Mosphat Luxury Apartment”, business details) and the
account through Meta’s business verification before the limits lift.

## Step 4 — Verify the webhook in Meta

Meta app → **WhatsApp → Configuration → Webhook → Edit**:

1. **Callback URL:** `https://mosphat.com.ng/api/whatsapp/webhook`
2. **Verify token:** the token at the top of this doc
3. **Verify and save** — Meta calls the URL and the server must echo its
   challenge. You can test the same handshake yourself (once
   `docs/custom-domain.md` is done and the certificate is live):

   ```bash
   curl "https://mosphat.com.ng/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=PASTE_YOUR_VERIFY_TOKEN_HERE&hub.challenge=test123"
   # → test123
   ```

   Before Meta will pass, `WHATSAPP_VERIFY_TOKEN` must exist in Netlify
   (Step 2) — check `/api/health`: `whatsapp.webhookConfigured` must be
   `true`. If the test link answers “WhatsApp webhook is not configured on
   the server yet”, the env var is missing (or set for the wrong deploy
   context); set it for Production and redeploy.

4. **Manage → Webhook fields:** subscribe at least **`messages`** (guest
   replies plus sent/delivered/read/failed receipts for our notifications).

If “Verify and save” fails, work from the troubleshooting table below —
most often the Netlify `WHATSAPP_VERIFY_TOKEN` is missing, has a trailing
space, or the deploy in Step 1 has not finished. `/api/health` reports
`whatsapp.webhookConfigured` and `whatsapp.messagingConfigured` as true/false
(flags only, never the values) so you can confirm what the server sees.

## Step 5 — Create and approve the message templates

Business Settings → **WhatsApp → Message templates → Create**. Category
**Utility**, language **English (US)** unless you set
`WHATSAPP_TEMPLATE_LANGUAGE`. The `otp` template must be **English (US)**
(`en_US`, not plain "English"/`en`): the OTP send always uses `en_US` and
Meta rejects a language that does not match the approved template. The server always sends five body parameters
in this order — `{{1}}` guest name, `{{2}}` booking reference, `{{3}}`
check-in, `{{4}}` check-out, `{{5}}` amount — so create the templates with
exactly these names and parameters:

**`booking_created`**

```text
Hello {{1}}, your Mosphat Luxury Apartment booking {{2}} is reserved.
Check-in: {{3}}
Check-out: {{4}}
Amount to pay: {{5}}
Please complete payment to confirm your stay.
```

**`payment_confirmed`**

```text
Hello {{1}}, your payment for Mosphat Luxury Apartment booking {{2}} is confirmed.
Check-in: {{3}}
Check-out: {{4}}
Amount paid: {{5}}
We look forward to welcoming you.
```

**`booking_cancelled`**

```text
Hello {{1}}, your Mosphat Luxury Apartment booking {{2}} has been cancelled.
Check-in: {{3}}
Check-out: {{4}}
Amount: {{5}}
If this was unexpected, please message us and we will help.
```

Approval can take minutes to hours. Until a template is approved, Meta
rejects sends with that template and the booking/payment itself is
unaffected — the guest still gets the on-screen receipt.

## Step 6 — Test end to end

1. Add your own mobile as a test recipient (API Setup → recipient list) when
   using Meta’s test number.
2. Make a real test booking with your phone number, and pay with a small
   Paystack test amount: expect `booking_created`, then
   `payment_confirmed`. Cancel it from My Bookings: expect
   `booking_cancelled`.
3. Reply to the message from WhatsApp: the reply appears in
   **Admin → Activity log** as a WhatsApp message.
4. If nothing arrives, open **Admin → Activity log** for a
   “WhatsApp delivery failed” row — it carries Meta’s reason — and check
   `/api/health` for the `whatsapp` flags.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Meta: “Unable to verify” / 403 | `WHATSAPP_VERIFY_TOKEN` in Netlify differs from the Meta field (copy/paste again; no trailing space), or the Step 1 deploy is not live yet |
| 404 at the Callback URL | Wrong path — it must end `/api/whatsapp/webhook` (the `/api/whatsapp-webhook` alias also routes, but paste the canonical one) |
| `/api/health` shows `webhookConfigured: false` | `WHATSAPP_VERIFY_TOKEN` not set in Netlify **Production** env (or set only in `.env.local`); set it, then redeploy so the functions pick it up |
| Meta cannot verify the `.com.ng` URL at all | The domain is not live on Netlify yet (DNS/TLS still propagating — see `docs/custom-domain.md`); use the identical path on `mosphat.netlify.app` temporarily |
| `/api/health` shows `messagingConfigured: false` | `WHATSAPP_ACCESS_TOKEN` or `WHATSAPP_PHONE_NUMBER_ID` missing |
| Bookings work, no WhatsApp ever arrives, no delivery-failed row | Template not yet approved, or sends are being refused before delivery — check Netlify function logs for “whatsapp send failed” and its Meta error code |
| Error 131030 | Recipient not in the test recipient list (test setup only) |
| Error 132000 / template language problems | Template name/language mismatch — approved name and `WHATSAPP_TEMPLATE_*` / `WHATSAPP_TEMPLATE_LANGUAGE` must agree. For `otp`, the approved language must be English (US) = `en_US` |
| Error about the 24-hour window | A plain-text fallback was used outside the customer-service window — approve the templates in Step 5 |
| Sends worked, then stopped about a day later | The ~24-hour sample access token expired — replace with the permanent System User token |
| 401 on webhook POSTs in the function logs | `WHATSAPP_APP_SECRET` does not match the Meta app that owns the webhook |

## Code map

| File | Job |
|---|---|
| `netlify/functions/whatsapp-webhook.mjs` | Callback URL: GET verification handshake + signed POST events |
| `netlify/functions/_lib/whatsapp.mjs` | Phone normalisation, signature check, template/text sending, `notifyBookingCreated` / `notifyPaymentConfirmed` / `notifyBookingCancelled`, webhook payload parsing |
| `netlify/functions/_lib/env.mjs` | `getWhatsAppConfig()` — every `WHATSAPP_*` env var in one place |
| `netlify/functions/bookings.mjs` | Calls the booking/cancellation notifiers |
| `netlify/functions/paystack-verify.mjs`, `paystack-webhook.mjs` | Call the payment notifier once, on the unpaid → confirmed change |
| `tests/whatsapp.test.mjs` | Verification handshake, signature checks, message shapes, and the never-break-the-booking guarantee |
