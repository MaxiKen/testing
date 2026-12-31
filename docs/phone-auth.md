# Phone sign-in & WhatsApp password recovery — backend setup

Guests can register with email **and/or** a WhatsApp number (at least one,
no verification code at signup), sign in with email + password, phone +
password, or a WhatsApp code, and recover a forgotten password by email
link or WhatsApp code. The code side is built; the steps below switch the
platform pieces on. **No SMS is involved anywhere** — Neon Auth generates
the codes, our `neon-phone-webhook` receiver delivers them to WhatsApp,
and Neon verifies them.

How the pieces fit:

- **Neon Auth phone plugin** — generates codes, checks them, creates
  sessions, resets passwords. It needs the guest's number *linked* to
  their account first; linking happens when they confirm their WhatsApp
  number at booking step 3 (ID & verification).
- **WhatsApp** — delivery only, via the OTP template.
- **Our receiver** (`netlify/functions/neon-phone-webhook.mjs`, route
  `/api/neon-phone-webhook`) — verifies Neon's Ed25519 signature against
  the JWKS at `NEON_AUTH_BASE_URL` (already configured; nothing to copy),
  extracts the code + phone number, and sends it via WhatsApp.

Phone-only accounts internally carry a placeholder email
(`<number>@phone.mosphat.com.ng`) because Neon accounts are keyed by
email. Guests never see it; their WhatsApp number is their contact, and
an email typed at booking step 3 is used for that booking's receipt.

## Step 1 — Neon Console: turn on Phone Authentication

1. Neon Console → your project → **Settings → Better Auth**.
2. In **Phone Authentication**, toggle **Enable Phone Authentication** on.
3. Leave **OTP Expiry** at 300 seconds (5 minutes).

## Step 2 — Neon Console: point the `send.otp` webhook at us

1. Same page → **Webhooks**.
2. **Enabled:** on. **Webhook URL:** `https://mosphat.com.ng/api/neon-phone-webhook`
   (exact URL, HTTPS — the site's final address, no redirects).
3. **Events:** tick `send.otp`. Tick `phone_number.verified` too (optional;
   harmless if unread).
4. **Timeout:** set to **10** seconds (our receiver verifies the signature
   and calls the WhatsApp API inside that window).
5. Save.

No secret to paste anywhere: signatures are Ed25519/JWKS, verified
automatically by the receiver.

## Step 3 — WhatsApp sending (the part that's already pending)

Codes can only arrive once WhatsApp sending is live:

1. Netlify env: permanent `WHATSAPP_ACCESS_TOKEN` (System User) +
   `WHATSAPP_PHONE_NUMBER_ID`. (See `docs/whatsapp.md`.)
2. Meta Business settings: approve the **`otp`** template
   (category Authentication, Copy code button, English US; fixed body
   "{{1}} is your verification code." — the server sends the code as both
   the body parameter and the Copy code button parameter). If you name it
   differently, set `WHATSAPP_TEMPLATE_OTP` in Netlify to your template's name.
3. Redeploy after changing env vars, then confirm
   `https://mosphat.com.ng/api/health` shows WhatsApp
   `messagingConfigured: true`.

Nothing else to configure: `NEON_AUTH_BASE_URL` / `NEON_AUTH_JWKS_URL`
are already set for the auth proxy, and the receiver reuses them.

## Step 4 — Test the whole loop (about 5 minutes)

1. Register with **only a WhatsApp number** (leave email blank) → account
   created, no code asked. Profile shows the phone, email "Not added".
2. Book a stay → at **ID & verification**, pick WhatsApp → **Send code** →
   code arrives on WhatsApp → enter it → "Contact verified ✓". (This is
   the step that links the number for sign-in/recovery.)
3. Log out → **Log in → WhatsApp number** → phone + your password → in.
   (If that ever fails, the page offers **Send WhatsApp code** instead —
   code sign-in with no password.)
4. Log out → **Forgot password → WhatsApp number** → code by WhatsApp →
   set a new password → log in with it.
5. Repeat with an email account: register with email only, log in with
   email + password, forgot-password sends the email reset link as before.

## Troubleshooting

- **Code never arrives:** Neon Console → Settings → Better Auth →
  Webhooks delivery log (status per event), then Netlify → site →
  **Functions** logs for `neon-phone-webhook` (signature failures or
  WhatsApp delivery errors are logged there). Usual causes: template not
  approved yet, expired test token, or Step 3 not finished.
- **"Invalid phone number or password" at phone login:** the number
  isn't linked in Neon yet — link it once via a booking's ID &
  verification step (or use email + password / the WhatsApp code button).
- **Phone login button errors before Step 1–2 are done:** expected —
  the plugin is off, so those endpoints answer 404 and the pages show a
  friendly fallback. Email flows are unaffected.

## Later, optional

True phone-first sign-up with no placeholder email needs self-managed
Better Auth on our own functions (Neon's managed plugin is sign-in for
existing accounts only). That's a bigger migration; the placeholder
approach above gives guests the same experience in the meantime.
