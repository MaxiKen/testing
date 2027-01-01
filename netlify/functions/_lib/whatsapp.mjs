/* WhatsApp Business Cloud API (Meta): receiving and sending.
 *
 * Two different jobs live here, and Meta treats them very differently:
 *
 * 1. RECEIVING — the webhook in ../whatsapp-webhook.mjs. Meta first sends a
 *    GET with hub.mode / hub.verify_token / hub.challenge; only an exact
 *    token match may answer with the challenge. Later events (guest replies,
 *    sent/delivered/read/failed receipts) arrive as POSTs signed with
 *    X-Hub-Signature-256 (HMAC-SHA256 of the raw body, keyed by the app
 *    secret).
 *
 * 2. SENDING — booking and payment notifications to guests. Meta only allows
 *    a free-form text message inside the 24-hour customer-service window that
 *    opens when the guest messages the business first. Outside that window a
 *    pre-approved *template* message is required, which is why every
 *    notification prefers its template (WHATSAPP_TEMPLATE_* env names, with
 *    the defaults below) and only falls back to plain text when no template
 *    name is configured.
 *
 * Rules borrowed from the activity log, because they matter here too:
 * - A WhatsApp failure must never fail the thing it announces. Every notify*
 *   function catches everything, is bounded by a timeout, and returns a
 *   result object instead of throwing — a Meta outage cannot lose a booking
 *   or a payment.
 * - No token is ever logged or returned. Errors surface Meta's code/message
 *   only.
 * - When WhatsApp is not configured (no access token / phone-number ID in
 *   Netlify), sending is a quiet no-op: the site must keep taking bookings
 *   long before the Meta app is finished. */

import crypto from "node:crypto";
import { getWhatsAppConfig } from "./env.mjs";
import { normalizePhone } from "./validate.mjs";

const SEND_TIMEOUT_MS = 8000;

/* Meta wants digits only, international format, no "+" or punctuation:
   "0810 007 2678" → "2348100072678". Returns "" for anything unusable. */
export function normalizeWhatsAppPhone(value) {
  const normalized = normalizePhone(value);
  if (!normalized) return "";
  const digits = normalized.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? digits : "";
}

/* Constant-time comparison via hashed digests, so the length of the supplied
   token/signature cannot be probed byte by byte. */
export function timingSafeTextEqual(a, b) {
  const left = crypto.createHash("sha256").update(String(a ?? "")).digest();
  const right = crypto.createHash("sha256").update(String(b ?? "")).digest();
  return crypto.timingSafeEqual(left, right);
}

/* Meta signs POST bodies as `sha256=<hex HMAC-SHA256(rawBody, appSecret)>`.
   The raw body — not a re-serialised one — is what must be hashed. */
export function verifyWhatsAppSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader) return false;
  const received = String(signatureHeader).trim();
  const hex = received.startsWith("sha256=") ? received.slice(7) : received;
  if (!/^[a-f0-9]{64}$/i.test(hex)) return false;
  const expected = crypto.createHmac("sha256", String(appSecret)).update(String(rawBody ?? "")).digest("hex");
  return timingSafeTextEqual(hex.toLowerCase(), expected);
}

/* ---------- formatting helpers (template parameters must never be empty) ---------- */

function paramText(value, fallback = "—") {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text || fallback;
}

export function formatWhatsAppDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "—" : value.toISOString().slice(0, 10);
  }
  const match = String(value ?? "").match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : paramText(value);
}

export function formatWhatsAppMoney(amount, currency = "NGN") {
  const value = Number(amount);
  const cur = paramText(currency || "NGN", "NGN");
  if (!Number.isFinite(value)) return `${cur} —`;
  return `${cur} ${value.toLocaleString("en-NG")}`;
}

/* The -- in the same order everywhere, so the templates created in Meta's
   dashboard (see docs/whatsapp.md) match what the server sends:
   {{1}} guest name · {{2}} reference · {{3}} check-in · {{4}} check-out ·
   {{5}} amount. */
export function bookingTemplateParams(booking = {}, { amount, currency } = {}) {
  return [
    paramText(booking.guest_name || booking.guestName || "Guest", "Guest"),
    paramText(booking.reference || "—"),
    formatWhatsAppDate(booking.check_in || booking.checkIn),
    formatWhatsAppDate(booking.check_out || booking.checkOut),
    formatWhatsAppMoney(amount ?? booking.total_amount ?? booking.totalAmount, currency || booking.currency || "NGN"),
  ];
}

export function bookingText(kind, booking = {}, { amount, currency } = {}) {
  const [name, reference, checkIn, checkOut, money] = bookingTemplateParams(booking, { amount, currency });
  if (kind === "payment_confirmed") {
    return `Hello ${name}, your payment for Mosphat Luxury Apartment booking ${reference} is confirmed.\nCheck-in: ${checkIn} from 2:00 PM\nCheck-out: ${checkOut} by 12:00 PM\nAmount paid: ${money}\nWe look forward to welcoming you.`;
  }
  if (kind === "booking_cancelled") {
    return `Hello ${name}, your Mosphat Luxury Apartment booking ${reference} has been cancelled.\nCheck-in: ${checkIn} from 2:00 PM\nCheck-out: ${checkOut} by 12:00 PM\nAmount: ${money}\nIf this was unexpected, please message us and we will help.`;
  }
  if (kind === "check_in") {
    return `Hello ${name}, welcome to Mosphat Luxury Apartment. Your stay ${reference} starts today — check-in is from 2:00 PM.\nCheck-out: ${checkOut} by 12:00 PM.\nSafe journey, and message us here if you need anything.`;
  }
  if (kind === "stay") {
    return `Hello ${name}, we hope you are comfortable at Mosphat Luxury Apartment (booking ${reference}). Reply here or message us if you need anything during your stay. Check-out is ${checkOut} by 12:00 PM.`;
  }
  if (kind === "check_out") {
    return `Hello ${name}, thank you for staying with Mosphat Luxury Apartment. Check-out for booking ${reference} is today by 12:00 PM. We hope you had a lovely stay — message us if you need anything as you leave.`;
  }
  return `Hello ${name}, your Mosphat Luxury Apartment booking ${reference} is reserved.\nCheck-in: ${checkIn} from 2:00 PM\nCheck-out: ${checkOut} by 12:00 PM\nAmount to pay: ${money}\nPlease complete payment to confirm your stay.`;
}

function ownerText(kind, booking = {}, { amount, currency } = {}) {
  const [, reference, checkIn, checkOut, money] = bookingTemplateParams(booking, { amount, currency });
  const label = {
    booking_created: "new booking reserved (awaiting payment)",
    payment_confirmed: "payment confirmed",
    booking_cancelled: "booking cancelled",
    check_in: "check-in day",
    stay: "during-stay check-in",
    check_out: "check-out day",
  }[kind] || kind;
  return `Mosphat alert: ${label} · ${reference} · ${paramText(booking.guest_name || booking.guestName)} · ${checkIn} → ${checkOut} · ${money}`;
}

/* ---------- sending ---------- */

/* One POST to the Graph API messages endpoint. Never throws. */
async function postMessage(payload, { fetchImpl, config } = {}) {
  const cfg = config || getWhatsAppConfig();
  if (!cfg.accessToken || !cfg.phoneNumberId) {
    return { ok: false, skipped: true, reason: "whatsapp_not_configured" };
  }
  const doFetch = fetchImpl || globalThis.fetch;
  const url = `https://graph.facebook.com/${cfg.apiVersion}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await doFetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      const message = data?.error?.message || `Meta returned HTTP ${res.status}`;
      console.warn("whatsapp send failed:", data?.error?.code || res.status, message);
      return { ok: false, skipped: false, status: res.status, code: data?.error?.code || null, error: message };
    }
    const sentMessage = data?.messages?.[0] || {};
    return {
      ok: true,
      skipped: false,
      status: res.status,
      id: sentMessage.id || null,
      messageStatus: sentMessage.message_status || null,
    };
  } catch (err) {
    console.warn("whatsapp send failed:", err?.name === "AbortError" ? "timed out" : err?.message || err);
    return { ok: false, skipped: false, error: err?.name === "AbortError" ? "WhatsApp request timed out." : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendWhatsAppText(to, body, opts = {}) {
  const phone = normalizeWhatsAppPhone(to);
  if (!phone) return { ok: false, skipped: true, reason: "invalid_phone" };
  const text = String(body ?? "").trim();
  if (!text) return { ok: false, skipped: true, reason: "empty_message" };
  return postMessage({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phone,
    type: "text",
    text: { body: text.slice(0, 4096) },
  }, opts);
}

export async function sendWhatsAppTemplate(to, templateName, params = [], opts = {}) {
  const phone = normalizeWhatsAppPhone(to);
  if (!phone) return { ok: false, skipped: true, reason: "invalid_phone" };
  const name = String(templateName || "").trim();
  if (!name) return { ok: false, skipped: true, reason: "no_template" };
  const cfg = opts.config || getWhatsAppConfig();
  const template = {
    name,
    language: { code: opts.languageCode || cfg.templateLanguage || "en_US" },
  };
  if (params.length) {
    template.components = [{
      type: "body",
      parameters: params.map(value => ({ type: "text", text: paramText(value) })),
    }];
  }
  return postMessage({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phone,
    type: "template",
    template,
  }, opts);
}

/* The OTP template is approved as English (US). It is deliberately not read
   from WHATSAPP_TEMPLATE_LANGUAGE, which belongs to the booking templates. */
export const OTP_TEMPLATE_LANGUAGE = "en_US";

/* Meta Authentication (copy-code) OTP templates have a fixed body —
   "<CODE> is your verification code." — and the code must be sent twice:
   once as the body parameter and once as the Copy code button parameter. */
export async function sendWhatsAppOtpTemplate(to, code, opts = {}) {
  const phone = normalizeWhatsAppPhone(to);
  if (!phone) return { ok: false, skipped: true, reason: "invalid_phone" };
  const otpCode = String(code ?? "").trim();
  if (!otpCode) return { ok: false, skipped: true, reason: "empty_code" };
  const cfg = opts.config || getWhatsAppConfig();
  const name = String(opts.templateName ?? cfg.templates?.otp ?? "").trim();
  if (!name) return { ok: false, skipped: true, reason: "no_template" };
  return postMessage({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phone,
    type: "template",
    template: {
      name,
      language: { code: opts.languageCode || OTP_TEMPLATE_LANGUAGE },
      components: [
        {
          type: "body",
          parameters: [{ type: "text", text: otpCode }],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: otpCode }],
        },
      ],
    },
  }, opts);
}

const KIND_TEMPLATE_KEY = {
  booking_created: "bookingCreated",
  payment_confirmed: "paymentConfirmed",
  booking_cancelled: "bookingCancelled",
  check_in: "checkIn",
  stay: "stay",
  check_out: "checkOut",
};

/* Notify the guest (template first, text as fallback), and — only when
   WHATSAPP_OWNER_PHONE is set — send the owner a short plain-text alert on a
   separate number. The owner copy never changes the guest result. */
async function sendBookingNotification(kind, booking = {}, opts = {}) {
  const cfg = opts.config || getWhatsAppConfig();
  const phone = normalizeWhatsAppPhone(booking.guest_phone || booking.guestPhone);
  if (!phone) return { ok: false, skipped: true, reason: "no_guest_phone" };

  const templateName = opts.templateName ?? cfg.templates?.[KIND_TEMPLATE_KEY[kind]] ?? "";
  const result = templateName
    ? await sendWhatsAppTemplate(phone, templateName, bookingTemplateParams(booking, opts), opts)
    : await sendWhatsAppText(phone, bookingText(kind, booking, opts), opts);

  let owner = null;
  const ownerPhone = normalizeWhatsAppPhone(opts.ownerPhone ?? cfg.ownerPhone);
  if (ownerPhone && ownerPhone !== phone) {
    try {
      owner = await sendWhatsAppText(ownerPhone, ownerText(kind, booking, opts), opts);
    } catch {
      owner = { ok: false, skipped: false, error: "owner notification failed" };
    }
  }
  return { ...result, owner };
}

async function notify(kind, booking, opts) {
  try {
    return await sendBookingNotification(kind, booking || {}, opts);
  } catch (err) {
    /* Belt and braces: sendBookingNotification already swallows Meta and
       network errors, but a notification must never break a booking. */
    console.warn("whatsapp notify failed:", err?.message || err);
    return { ok: false, skipped: false, error: String(err?.message || err) };
  }
}

/* Booking reserved at checkout — the 20-minute hold has started. */
export function notifyBookingCreated(booking, opts = {}) {
  return notify("booking_created", booking, opts);
}

/* Paystack money received and the booking confirmed. Callers pass the
   verified { amount, currency } so the message quotes what was actually
   charged, not the booking row's say-so. */
export function notifyPaymentConfirmed(booking, opts = {}) {
  return notify("payment_confirmed", booking, opts);
}

/* Guest-cancelled (or admin-cancelled) booking. */
export function notifyBookingCancelled(booking, opts = {}) {
  return notify("booking_cancelled", booking, opts);
}

/* Stay-lifecycle messages sent by the daily scheduled function
   (netlify/functions/stay-messages.mjs): kind is check_in | stay | check_out. */
export function notifyStayMessage(booking, kind, opts = {}) {
  return notify(kind, booking, opts);
}

/* ---------- receiving: flatten a webhook payload into plain events ---------- */

/* Meta nests everything: entry[] → changes[] → value.messages/statuses, with
   sender names in a sibling contacts[]. This returns a flat list the webhook
   handler (and the tests) can work with without re-learning that shape. */
export function parseWebhookPayload(payload) {
  const events = [];
  if (!payload || typeof payload !== "object") return events;

  for (const entry of payload.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value || {};
      const contactsById = new Map();
      for (const contact of value.contacts || []) {
        if (contact?.wa_id) contactsById.set(String(contact.wa_id), contact);
      }

      for (const message of value.messages || []) {
        const text = message?.text?.body
          || message?.button?.text
          || message?.interactive?.button_reply?.title
          || message?.interactive?.list_reply?.title
          || "";
        const from = String(message?.from || "");
        events.push({
          kind: "message",
          id: message?.id || null,
          from,
          type: message?.type || "unknown",
          text: String(text).replace(/\s+/g, " ").trim().slice(0, 500),
          timestamp: message?.timestamp || null,
          profileName: contactsById.get(from)?.profile?.name || "",
        });
      }

      for (const status of value.statuses || []) {
        const error = status?.errors?.[0];
        events.push({
          kind: "status",
          id: status?.id || null,
          recipient: String(status?.recipient_id || ""),
          status: status?.status || "",
          timestamp: status?.timestamp || null,
          error: error ? { code: error.code ?? null, title: error.title || "", message: error.message || "" } : null,
        });
      }
    }
  }
  return events;
}
