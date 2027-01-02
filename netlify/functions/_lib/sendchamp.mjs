/* Sendchamp: the one outbound messaging provider.
 *
 * Everything the site sends to a guest's phone goes through here — WhatsApp
 * messages, WhatsApp number checks, OTP codes and (optionally) SMS. Meta is no
 * longer called directly: Sendchamp is the Meta Business Solution Provider, so
 * the WhatsApp Business Platform is still underneath, but the account
 * paperwork, the template register and the billing wallet are Sendchamp's.
 *
 * Endpoints used (https://sendchamp.readme.io):
 *   POST /whatsapp/validate       { phone_number }            → is the number on WhatsApp?
 *   POST /whatsapp/message/send   { sender, recipient, … }    → template or plain text
 *   POST /sms/send                { to[], message, … }        → SMS fallback channel
 *
 * Rules carried over from the Meta client this replaces, because they are the
 * reason booking and payment code can call messaging without try/catch:
 *
 * - A send failure must never fail the thing it announces. Every function here
 *   catches everything, is bounded by a timeout, and returns a result object.
 * - No key is ever logged or returned. Errors surface Sendchamp's own message
 *   only.
 * - When SENDCHAMP_API_KEY (or the sender/template a channel needs) is unset,
 *   sending is a quiet no-op that reports `skipped`, so the site keeps taking
 *   bookings before the account is funded.
 */

import { getSendchampConfig } from "./env.mjs";

const SEND_TIMEOUT_MS = 8000;

/* Sendchamp — like Meta — wants digits only, international, no "+" or
   punctuation: "0810 007 2678" → "2348100072678". Returns "" as unusable. */
export function normalizeSendchampPhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  /* A Nigerian number typed with a trunk zero and no country code. */
  if (digits.length === 11 && digits.startsWith("0")) return `234${digits.slice(1)}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : "";
}

/* Sendchamp answers HTTP 200 for a great deal, including refusals, so the
   body's own `code`/`status` fields are what decide success. */
function sendchampSucceeded(res, data) {
  if (!res.ok) return false;
  if (data && typeof data.status === "string") return data.status.toLowerCase() === "success";
  return data?.code === 200;
}

function sendchampMessage(data, res) {
  const errors = data?.errors;
  if (typeof errors === "string" && errors.trim()) return errors.trim();
  if (Array.isArray(errors) && errors.length) {
    const first = errors[0];
    return String(first?.details || first?.title || first?.message || "").trim()
      || JSON.stringify(first).slice(0, 200);
  }
  return String(data?.message || `Sendchamp returned HTTP ${res.status}`).slice(0, 300);
}

/* One POST to Sendchamp. Never throws. */
async function post(path, payload, { fetchImpl, config } = {}) {
  const cfg = config || getSendchampConfig();
  if (!cfg.apiKey) {
    return { ok: false, skipped: true, reason: "sendchamp_not_configured" };
  }
  const doFetch = fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!sendchampSucceeded(res, data)) {
      const message = sendchampMessage(data, res);
      console.warn("sendchamp send failed:", res.status, message);
      return { ok: false, skipped: false, status: res.status, code: data?.code ?? null, error: message };
    }
    return {
      ok: true,
      skipped: false,
      status: res.status,
      id: data?.data?.provider_reference || data?.data?.id || data?.data?.reference || null,
      messageStatus: data?.data?.provider_status || data?.data?.status || null,
    };
  } catch (err) {
    const message = err?.name === "AbortError" ? "Sendchamp request timed out." : String(err?.message || err);
    console.warn("sendchamp send failed:", message);
    return { ok: false, skipped: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- is this number on WhatsApp? ---------- */

/* The one thing Meta's own Cloud API cannot do: ask whether a number has a
   WhatsApp account before messaging it. Sendchamp can.
 *
 * Three outcomes, and the caller must treat them differently:
 *   true  — Sendchamp says the number is on WhatsApp.
 *   false — it says it is not. Worth telling the guest, never worth blocking a
 *           booking over: privacy settings and recycled numbers produce false
 *           negatives.
 *   null  — unknown (not configured, bad number, network). Say nothing.
 *
 * A delivered OTP is still the only real proof of WhatsApp; this is a courtesy
 * check that catches a typo before the guest waits for a code that cannot
 * arrive. */
export async function checkWhatsAppNumber(phone, opts = {}) {
  const number = normalizeSendchampPhone(phone);
  if (!number) return { ok: false, skipped: true, onWhatsApp: null, reason: "invalid_phone" };

  const cfg = opts.config || getSendchampConfig();
  if (!cfg.apiKey) return { ok: false, skipped: true, onWhatsApp: null, reason: "sendchamp_not_configured" };

  const doFetch = opts.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await doFetch(`${cfg.baseUrl}/whatsapp/validate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ phone_number: number }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (data?.code === 400) {
      /* "invalid phone number": a real answer about the number. */
      return { ok: true, skipped: false, onWhatsApp: false, phone: number, reason: "invalid_phone" };
    }
    if (!sendchampSucceeded(res, data)) {
      return { ok: false, skipped: false, onWhatsApp: null, error: sendchampMessage(data, res) };
    }
    const valid = data?.data?.is_valid;
    if (typeof valid !== "boolean") {
      return { ok: false, skipped: false, onWhatsApp: null, reason: "unreadable", error: "No is_valid in the answer." };
    }
    return { ok: true, skipped: false, onWhatsApp: valid, phone: data?.data?.phone_number || number };
  } catch (err) {
    const message = err?.name === "AbortError" ? "Sendchamp request timed out." : String(err?.message || err);
    return { ok: false, skipped: false, onWhatsApp: null, error: message };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- WhatsApp sending ---------- */

/* A template message is the only kind Sendchamp (via Meta) will deliver to
   someone who has not messaged you in the last 24 hours, which is every OTP and
   every booking notification. `templateCode` is the UUID Sendchamp's dashboard
   shows for the approved template — not a human-readable name. */
export async function sendWhatsAppTemplate({ to, templateCode, params = [] } = {}, opts = {}) {
  const phone = normalizeSendchampPhone(to);
  if (!phone) return { ok: false, skipped: true, reason: "invalid_phone" };
  const code = String(templateCode || "").trim();
  if (!code) return { ok: false, skipped: true, reason: "no_template" };

  const cfg = opts.config || getSendchampConfig();
  const sender = normalizeSendchampPhone(opts.sender || cfg.whatsappSender);
  if (!sender) return { ok: false, skipped: true, reason: "no_sender" };

  /* Sendchamp numbers body parameters from 1; a blank parameter is refused by
     Meta, so every slot gets a visible placeholder. */
  const body = {};
  params.forEach((value, index) => {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    body[String(index + 1)] = text || "—";
  });

  return post("/whatsapp/message/send", {
    sender,
    recipient: phone,
    type: "template",
    template_code: code,
    custom_data: { Body: body },
  }, opts);
}

/* Plain text only delivers inside the 24-hour customer-service window, so it is
   the fallback used when no template code is configured, never the default. */
export async function sendWhatsAppText({ to, text } = {}, opts = {}) {
  const phone = normalizeSendchampPhone(to);
  if (!phone) return { ok: false, skipped: true, reason: "invalid_phone" };
  const message = String(text ?? "").trim();
  if (!message) return { ok: false, skipped: true, reason: "empty_message" };

  const cfg = opts.config || getSendchampConfig();
  const sender = normalizeSendchampPhone(opts.sender || cfg.whatsappSender);
  if (!sender) return { ok: false, skipped: true, reason: "no_sender" };

  return post("/whatsapp/message/send", {
    sender,
    recipient: phone,
    type: "text",
    message: message.slice(0, 4096),
  }, opts);
}

/* ---------- SMS (the channel a guest can switch to later) ---------- */

/* `dnd` is the transactional route: it reaches numbers on Do-Not-Disturb, which
   is where OTPs and booking updates belong. It needs an approved Sender ID; the
   default "Sendchamp" works before one is registered. */
export async function sendSms({ to, text, sender, route } = {}, opts = {}) {
  const phone = normalizeSendchampPhone(to);
  if (!phone) return { ok: false, skipped: true, reason: "invalid_phone" };
  const message = String(text ?? "").trim();
  if (!message) return { ok: false, skipped: true, reason: "empty_message" };

  const cfg = opts.config || getSendchampConfig();
  return post("/sms/send", {
    to: [phone],
    message: message.slice(0, 900),
    sender_name: sender || cfg.smsSender || "Sendchamp",
    route: route || cfg.smsRoute || "dnd",
  }, opts);
}
