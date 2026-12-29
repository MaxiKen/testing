# Connecting mosphat.com.ng (WhoGoHost) to Netlify

The domain was bought at WhoGoHost. The website itself stays hosted on
Netlify — WhoGoHost only remains the registrar and DNS host. This guide
connects the two, turns on HTTPS, and then moves the WhatsApp webhook and
the Meta app settings onto the new domain.

Nothing here changes where the site code lives or how bookings work. The
repo already points its canonical URLs, sitemap and `robots.txt` at
`https://mosphat.com.ng`; until DNS below is live, the site simply keeps
answering on `mosphat.netlify.app` as today.

## The short version

| Where | What |
|---|---|
| **Netlify** | Add `mosphat.com.ng` (+ `www`) as a custom domain, make the root domain primary |
| **WhoGoHost DNS** | `@` **A** record → `75.2.60.5`; `www` **CNAME** → `mosphat.netlify.app`; delete other A/AAAA records on those names; leave MX/TXT email records alone |
| **Netlify HTTPS** | Provision the TLS certificate once DNS resolves (automatic retries) |
| **Meta / WhatsApp** | Callback URL → `https://mosphat.com.ng/api/whatsapp/webhook`; verify the domain by DNS TXT; set Privacy/Terms URLs on the new domain |

Keep WhoGoHost as the DNS host (do **not** switch nameservers to Netlify):
their panel already holds any email records for the domain, and records are
easier to edit there. Netlify supports this “external DNS” setup fully.

## Step 1 — Add the domain in Netlify

1. Netlify dashboard → project **mosphat** → **Domain management**.
2. **Add domain** → enter `mosphat.com.ng` → **Verify** → **Add domain**.
   Netlify will show “Pending DNS verification” — that is expected; DNS
   comes next.
3. Add `www.mosphat.com.ng` as an additional domain/alias for the site.
4. Set the **primary domain** to `mosphat.com.ng` (domain options menu →
   “Set as primary domain”) so `www.` redirects to the root domain instead
   of serving a duplicate site.

## Step 2 — Point the domain at Netlify in WhoGoHost DNS

Log in to the WhoGoHost client area and either:

- **Client area DNS:** Domains → **Manage DNS** → open the zone for
  `mosphat.com.ng` (Add zone first if there is none) → Add/Edit records, or
- **cPanel:** open cPanel for the hosting account → **Domains → Zone
  Editor** → **Manage** next to `mosphat.com.ng` → **Add Record**.

First confirm the domain’s nameservers are WhoGoHost’s
(`nsa.whogohost.com`, `nsb.whogohost.com`) — records edited in the panel
only take effect while WhoGoHost is the DNS host.

Set these records (TTL `3600` if the panel lets you choose; WhoGoHost’s
default `14400` also works):

| Type | Name | Value | Notes |
|---|---|---|---|
| A | `@` (root; in cPanel use the full domain name) | `75.2.60.5` | Netlify’s load-balancer IP |
| CNAME | `www` | `mosphat.netlify.app` | Your Netlify site subdomain — hostname only, no `https://` |

Then clean up conflicts — this step is what most often blocks the
certificate:

- **Delete every other A record** on `@` (e.g. one pointing at WhoGoHost
  hosting). Exactly one A record may remain: `75.2.60.5`.
- **Delete any AAAA (IPv6) records** on `@` and `www` — Netlify’s load
  balancer does not use IPv6, and leftover AAAA records fail certificate
  checks.
- On `www`, keep only the CNAME above (a name cannot have a CNAME and an
  A record at the same time).

**Do not touch:** MX records and TXT records (SPF/DKIM/DMARC) — those are
your email. Editing only the `@` A and `www` CNAME leaves mail working.

(If your WhoGoHost panel offers an **ALIAS/ANAME** record type, Netlify
prefers `@` ALIAS → `apex-loadbalancer.netlify.com` instead of the A
record. cPanel normally does not offer it — the A record is the standard
fallback and works.)

Save. DNS changes can take a few hours and up to 24–48 hours to spread
everywhere.

## Step 3 — Check propagation, then get HTTPS

1. On a DNS checker (e.g. dnschecker.org): an **A** lookup for
   `mosphat.com.ng` should show `75.2.60.5` in (eventually) all locations,
   and a **CNAME** lookup for `www.mosphat.com.ng` should show
   `mosphat.netlify.app`.
2. In Netlify → **Domain management → HTTPS**, provision/verify the TLS
   certificate. Netlify retries automatically (every 10 minutes for the
   first day), so once DNS is fully propagated the certificate issues
   itself — you may still click the verify/provision button.
3. Confirm in a browser: `https://mosphat.com.ng` loads the site with a
   padlock, `https://www.mosphat.com.ng` redirects to it, and typing
   `http://` upgrades to HTTPS.

If the certificate keeps failing after a day: re-check for extra A/AAAA
records, disable **DNSSEC** at WhoGoHost if it was switched on (Netlify DNS
does not support it), and make sure no **CAA** record blocks Let’s Encrypt.

## Step 4 — After the domain is live, update the outside services

The site now answers on both domains and its canonical/sitemap URLs already
use `mosphat.com.ng`, but a few dashboards store URLs explicitly:

- **Meta / WhatsApp:** Step 5 below.
- **Paystack:** update the webhook URL to
  `https://mosphat.com.ng/api/paystack/webhook`.
- **Neon Auth** (sign-in): if its dashboard lists trusted/redirect domains,
  add `https://mosphat.com.ng`.
- **Google Search Console** (if you use it): add a domain property for
  `mosphat.com.ng` and submit `https://mosphat.com.ng/sitemap.xml`.

## Step 5 — WhatsApp on the new domain (Meta)

The server-side work is already done: the webhook answers at
`/api/whatsapp/webhook` on **any** domain the site is served from, and
`/api/health` reports `whatsapp.webhookConfigured` (token set) and
`whatsapp.messagingConfigured` (sending set up). What remains is Meta-side
configuration on the new domain.

### 5.1 Move the webhook callback to the new domain

Once `https://mosphat.com.ng` loads over HTTPS:

1. Meta app → **WhatsApp → Configuration → Webhook → Edit**.
2. **Callback URL:** `https://mosphat.com.ng/api/whatsapp/webhook`
3. **Verify token:** exactly the value of `WHATSAPP_VERIFY_TOKEN` in Netlify
   (the rotated token shared privately — never write it in this repo;
   Netlify’s secret scanner blocks deploys that contain it).
4. **Verify and save**, then subscribe the `messages` field.

Test the handshake yourself first — it must reply with only `test12345`:

```
https://mosphat.com.ng/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=<YOUR_TOKEN>&hub.challenge=test12345
```

(Swapping the domain in Meta to `.com.ng` is a one-line edit; the token and
Netlify env var do not change. Until the certificate is live, keep Meta on
`https://mosphat.netlify.app/api/whatsapp/webhook`.)

### 5.2 Verify the domain in Meta Business Settings

Meta asks businesses to prove they own their website domain. Do it by DNS:

1. Meta Business Suite → **Settings → Domains** (in some layouts under
   **Brand safety**) → **Add** → enter `mosphat.com.ng` (root domain only —
   no `www`, no `https://`).
2. Choose the **DNS TXT** method and copy the verification value Meta shows
   (it looks like `meta-verification=<random code>`).
3. In WhoGoHost DNS (same panel as Step 2) **Add Record**:
   Type `TXT`, Name `@`, Value = exactly Meta’s code, TTL 3600/14400.
   Add it as its own TXT record — do not edit the existing SPF TXT record.
4. Back in Meta, click **Verify domain** once the record has propagated
   (minutes to a few hours).

### 5.3 Meta app settings (Basic) — URLs Meta requires

In the Meta developer app → **Settings → Basic**:

| Field | Value |
|---|---|
| App domains | `mosphat.com.ng` |
| Privacy Policy URL | `https://mosphat.com.ng/pages/privacy-policy.html` |
| Terms of Service URL | `https://mosphat.com.ng/pages/terms.html` |
| User data deletion instructions URL | `https://mosphat.com.ng/pages/privacy-policy.html` (its “Your rights” section explains how to request deletion) |
| App contact email | a monitored address — ideally one on this domain (Step 6), the current Gmail until then |
| Category / icon | Messaging; upload the app icon (1024×1024) |

The Privacy and Terms pages linked above are real, finished pages on this
site (data we collect incl. WhatsApp booking messages, Paystack payments,
contact details for deletion requests) — not placeholders.

### 5.4 Business verification and WhatsApp profile

- **Business Suite → Security Center → Business Verification:** legal
  business name, address, phone and website (`https://mosphat.com.ng`)
  exactly as on your registration documents (e.g. CAC certificate); be
  ready to upload the document. Details on the website, in Meta and on the
  documents must match, and the site must load over HTTPS with the business
  name/address visible — it now does.
- **WhatsApp profile:** set the business **website** to
  `https://mosphat.com.ng`, with the correct email and address.

### 5.5 Still needed before messages actually send

Verifying the webhook only receives events. Sending booking notifications
additionally needs (see `docs/whatsapp.md` Steps 2 and 5): permanent
`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`
in Netlify, and the three approved templates (`booking_created`,
`payment_confirmed`, `booking_cancelled`). `/api/health` shows
`messagingConfigured: true` when the token + phone ID are in place.

## Step 6 — Email on the new domain (optional, recommended)

Meta prefers a contact/verification email **on your own domain**. If you
bought hosting with WhoGoHost, create a mailbox there (cPanel → Email
Accounts), e.g. `hello@mosphat.com.ng`, and test sending/receiving. The MX
records are already WhoGoHost’s — another reason to keep WhoGoHost DNS and
*not* move nameservers to Netlify.

Once that mailbox works: set it as the site email in **Admin → Site
Settings** (the live site reads it from there), use it as the Meta app
contact email, and update the address printed on the Privacy/Terms pages.

## Completion checklist

- [ ] `mosphat.com.ng` added in Netlify; primary domain = root, `www` redirects to it
- [ ] WhoGoHost DNS: sole `@` A → `75.2.60.5`; `www` CNAME → `mosphat.netlify.app`; no stray A/AAAA; MX/TXT untouched
- [ ] DNS checker shows the new records everywhere
- [ ] Netlify HTTPS certificate issued; padlock on `https://mosphat.com.ng`
- [ ] Paystack webhook URL updated (Step 4); Neon Auth trusted domains checked
- [ ] Meta webhook callback switched to `.com.ng` and **Verify and save** passes (`/api/health`: `webhookConfigured: true`)
- [ ] Domain verified in Meta Business Settings via DNS TXT
- [ ] Meta app Basic settings: App domains, Privacy URL, Terms URL, deletion URL, contact email, icon
- [ ] Business verification submitted; WhatsApp profile website set
- [ ] Sending: permanent access token + phone-number ID in Netlify (`messagingConfigured: true`); templates approved
- [ ] (Optional) `hello@mosphat.com.ng` mailbox created and set in Admin → Site Settings

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Site still shows WhoGoHost parking/placeholder | DNS not propagated yet, or old A record still present alongside the new one — delete it |
| Certificate pending/failing in Netlify | Extra A record, leftover AAAA record, DNSSEC on, or a CAA record excluding Let’s Encrypt (Step 3) |
| `www` version errors or duplicates the site | `www` CNAME missing/wrong, or root domain not set as Netlify primary domain |
| Email stopped working | MX/TXT records were deleted or nameservers were moved — restore WhoGoHost MX/TXT; keep WhoGoHost DNS |
| Meta: “Unable to verify” the callback | Domain not live over HTTPS yet, token in Meta ≠ `WHATSAPP_VERIFY_TOKEN` in Netlify, or `/api/health` shows `webhookConfigured: false` |
| Meta domain verification TXT not found | Wrong record name/value (separate TXT at `@`, exact code), or propagation still pending |
| Deploy fails with a secret-scanning error | An env value (e.g. the WhatsApp token) was written into a repo/committed file — remove it; tokens live only in Netlify + Meta |

## Alternative not taken: Netlify DNS

You *can* move nameservers from WhoGoHost to Netlify’s four nameservers
(shown in Netlify → Domain management → “Set up Netlify DNS”) and manage
all records in Netlify. Don’t do this unless you first copy **every**
existing record — especially MX/TXT email records — into Netlify DNS,
or mail for the domain breaks. Keeping WhoGoHost DNS with the two records
in Step 2 achieves the same result with less risk.
