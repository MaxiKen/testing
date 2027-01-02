# Accounts, codes and notifications (Sendchamp)

How a guest signs in, proves their number, and gets messages. Everything outbound
goes through **Sendchamp**; Meta and Neon's phone plugin are no longer part of it.

## The shape of an account

A **phone number is the account**. There is one page — `/pages/login.html` — and
one form. The server decides whether that number is new:

| What the server finds | What happens |
|---|---|
| Number not on file | The account is created (a name is required once), signed in |
| Number on file, password matches | Signed in |
| Number on file, password wrong | "That password doesn't match" + the code recovery route |
| Number on file but **no password yet** (made before this change, or by the owner in Admin) | `409 needs_verification` → the page opens the code panel so the number is *claimed*, never guessed |

The email address is **not** an identity any more. It is optional and exists for
two reasons only: a receipts address at payment, and the optional email channel.
`/pages/register.html`, `forgot-password.html` and `reset-password.html` are gone;
`netlify.toml` redirects all three to `/pages/login.html`.

Sessions are ours: a random token in an HttpOnly, Secure, SameSite=Lax cookie,
stored as a SHA-256 hash in `account_sessions` (`_lib/accounts.mjs`,
`_lib/auth.mjs`). Passwords are scrypt with the cost parameters inside the hash,
so they can be raised later without invalidating anyone.

**Neon Auth is still there, deliberately.** It backs the owner's admin login and
any account that predates this change. `getSession()` tries our cookie first and
falls back to Neon, so `/api/me`, bookings, admin pages and Paystack keep the
`{ session, user, profile }` shape they always had. Staff sign in from the quiet
"Staff sign-in" link at the bottom of the account page.

`ADMIN_PHONES` (comma separated) promotes a phone number to admin on first
sign-in; `ADMIN_EMAILS` still works for the Neon path.

## "Confirm the number is on WhatsApp"

`POST /api/account { action: "check", phone }` → Sendchamp
`POST /whatsapp/validate`. This is the one thing Meta's own Cloud API cannot do
(its On-Premises `/contacts` endpoint was retired with that API in October 2025),
and it is the main reason Sendchamp is the provider.

Three answers, treated differently:

- **true** — show "✓ on WhatsApp, codes arrive there".
- **false** — tell the guest, but never block them: privacy settings and recycled
  numbers produce false negatives, and SMS is a valid fallback.
- **null** — we could not ask. Say nothing. Never accuse a correct number.

It never reveals whether the number has an account, so the page cannot be used to
enumerate guests. A *delivered OTP* remains the only real proof.

## Codes, and why they are ours

`OTP_SIGNING_KEY` signs a hash of each code, stored in `otp_challenges` with a
10-minute expiry and 5 attempts. **Sendchamp's own `/verification` product is
deliberately not used**: their published price for it has been reported at
several times the advertised rate, and it would move expiry/attempt policy to
them. We generate the code, send it as one WhatsApp template message, and verify
it ourselves — one message per code instead of a send charge plus a confirm
charge.

## What gets sent, and when

| Event | Trigger | Channel |
|---|---|---|
| Sign-in / password recovery code | "Forgot your password?" on the account page | WhatsApp (SMS if chosen) |
| Contact verification code | Booking step 3, or Edit profile (once per contact) | Guest's chosen channel |
| Booking reserved | Booking created (20-minute hold) | Guest's chosen channel |
| Payment confirmed | Paystack verified (return or webhook, once) | Guest's chosen channel |
| Booking cancelled | Guest/admin cancels | Guest's chosen channel |
| Check-in day | Daily 08:00 UTC run | Guest's chosen channel |
| Each day of the stay | Daily run | Guest's chosen channel |
| Check-out day | Daily run | Guest's chosen channel |

Channels are `whatsapp` (default), `sms`, `email`, stored in
`user_profiles.notification_preference` and changed any time on Edit profile —
that is the "later on, set where I want my codes and messages" requirement. The
owner always gets a WhatsApp alert on the Admin → Site Settings number, falling
back to `WHATSAPP_OWNER_PHONE`.

Check-in is **2:00 PM**, check-out is **12:00 PM**, in every message.

A messaging failure never fails a booking or a payment: every sender in
`_lib/sendchamp.mjs` catches its own errors and returns a result object.

## Connect Sendchamp (this is the whole setup)

1. **Account and wallet.** Sign up at sendchamp.com, fund the wallet. Naira
   billing is the point of using them.
2. **Activate a WhatsApp sender.** Sendchamp dashboard → WhatsApp → Activate
   number. This is the Meta onboarding, done by them: choose a plan, submit
   business details, verify the number. A number that is currently on the
   WhatsApp Business *app* cannot be moved without deleting it from the phone
   first — decide that deliberately, because guests see that number on the site.
3. **Approve the templates.** WhatsApp → Templates → create. Ask Sendchamp for
   the category each one needs. The body parameters are fixed by
   `_lib/messages.mjs`:
   - `otp` (Authentication, copy-code): **one** parameter, the code.
   - booking templates (Utility): **five** parameters, in this order —
     `{{1}}` guest name · `{{2}}` reference · `{{3}}` check-in · `{{4}}` check-out
     · `{{5}}` amount.
4. **Copy the codes.** Each approved template has a **UUID**, not a name. Paste
   them into Netlify:

   ```
   SENDCHAMP_API_KEY=            # dashboard → Settings → API keys
   SENDCHAMP_WHATSAPP_SENDER=    # activated business number, digits only
   SENDCHAMP_TEMPLATE_OTP=
   SENDCHAMP_TEMPLATE_BOOKING_CREATED=
   SENDCHAMP_TEMPLATE_PAYMENT_CONFIRMED=
   SENDCHAMP_TEMPLATE_BOOKING_CANCELLED=
   SENDCHAMP_TEMPLATE_CHECKIN=
   SENDCHAMP_TEMPLATE_STAY=
   SENDCHAMP_TEMPLATE_CHECKOUT=
   SENDCHAMP_SMS_SENDER=         # optional: approved Sender ID
   SENDCHAMP_SMS_ROUTE=dnd       # transactional route, reaches DND numbers
   ADMIN_PHONES=                 # the owner's number, for admin
   ```

5. **Redeploy, then check** `https://mosphat.com.ng/api/health`:
   `services.sendchamp.messagingConfigured` must be `true`, and
   `services.sendchamp.templates.*` should show which templates the server can
   actually see. Admin → Site Settings → Booking messages shows the same flags in
   words.

A template code left empty does not break anything: that message falls back to
plain text, which Meta delivers only inside the 24-hour customer-service window.
Codes still work if `SENDCHAMP_TEMPLATE_OTP` is wrong — they just may be refused.

## Costs, in the order they matter

- Meta's rate for a Nigerian number is **$0.0067** per utility/authentication
  message (≈ ₦9) and **$0.0516** per marketing message (≈ ₦69); each business
  number gets **1,000 free service replies a month**. Sendchamp passes that
  through and adds its own margin — **ask them for the current per-message rate
  and the monthly plan fee in writing**, because their published ₦2.75 is below
  Meta's own cost and cannot be the whole story.
- Every sign-in that needs a code, every booking event and every stay message is
  one message. A 60-booking month is roughly 500 messages.
- SMS costs more per message than WhatsApp. That is why WhatsApp is the default
  and SMS is opt-in.

## Security notes

- Sign-in and recovery are rate limited (20 requests per 10 minutes per address)
  and reject cross-origin writes (`_lib/guard.mjs`).
- Codes are compared in constant time; sessions store only a token hash.
- Changing the sign-in number clears the password and its verification: the new
  number must be claimed with a code.
- Booking lookup needs **reference + phone**, both matching. A reference alone
  still returns a redacted public receipt (no contact details, no ID, no notes).
- `/api/bookings?mine=1` returns only the signed-in account's bookings.

## Troubleshooting

| Symptom | Cause, in order of likelihood |
|---|---|
| "WhatsApp codes aren't switched on yet" | `SENDCHAMP_API_KEY` missing, or no `SENDCHAMP_WHATSAPP_SENDER` |
| Code never arrives | Template not approved, wrong UUID in `SENDCHAMP_TEMPLATE_OTP`, or the number is not on WhatsApp (check with the validate call) |
| `insufficient funds` in the function log | Wallet empty |
| "This number was added before phone sign-in" | Expected for accounts with no password: use the code panel once to claim it |
| Owner cannot reach Admin | Their number is not in `ADMIN_PHONES`, or they should use Staff sign-in with their email |
| "Email is off" in Admin | `BREVO_API_KEY` unset — email guests get nothing until it is set |
