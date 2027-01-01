import crypto from "node:crypto";
import { getAuthConfig, json } from "./_lib/env.mjs";
import { sendOtpMessage } from "./_lib/notifications.mjs";
import {
  buildTrace,
  classifyNeonWebhookReason,
  classifySendResult,
  maskPhone,
  recordOtpTrace,
} from "./_lib/otp-diagnosis.mjs";

/* Neon Auth `send.otp` webhook receiver (docs/phone-auth.md).
 *
 * Neon Auth (Managed Better Auth) generates one-time codes for phone
 * sign-in, phone linking and phone password reset, then fires this
 * BLOCKING webhook instead of delivering the code itself. We forward the
 * code to WhatsApp with the same OTP sender the booking verification uses
 * (template first, plain text fallback). Neon verifies the code the guest
 * types back, issues the session and owns the password — WhatsApp is only
 * the delivery channel.
 *
 * Authenticity: Managed Better Auth signs webhooks with Ed25519 detached
 * JWS. We verify against the JWKS published at
 * <NEON_AUTH_BASE_URL>/.well-known/jwks.json before touching the payload,
 * and reject timestamps older than 5 minutes. */

const handledEvents = new Set();
let jwksCache = null;

async function fetchJwks(baseUrl) {
  const res = await fetch(`${baseUrl}/.well-known/jwks.json`);
  if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
  return res.json();
}

/* Returns "ok", or the reason the request was refused (see
   classifyNeonWebhookReason in _lib/otp-diagnosis.mjs). */
async function verifyNeonWebhook(rawBody, headers) {
  const pick = (...names) => names.map(name => headers.get(name)).find(Boolean) || "";
  const signature = pick("neon-better-auth-signature", "x-neon-signature");
  const kid = pick("neon-better-auth-signature-kid", "x-neon-signature-kid");
  const timestamp = pick("neon-better-auth-timestamp", "x-neon-timestamp");
  if (!signature || !kid || !timestamp) return "missing_headers";
  const tsMs = Number(timestamp);
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) return "stale_timestamp";

  const { baseUrl } = getAuthConfig();
  if (!baseUrl) return "no_auth_config";

  if (!jwksCache) jwksCache = await fetchJwks(baseUrl);
  let jwk = (jwksCache.keys || []).find(key => key.kid === kid);
  if (!jwk) {
    jwksCache = await fetchJwks(baseUrl);
    jwk = (jwksCache.keys || []).find(key => key.kid === kid);
  }
  if (!jwk) return "unknown_kid";

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const [headerB64, emptyPayload, signatureB64] = signature.split(".");
  if (emptyPayload !== "" || !headerB64 || !signatureB64) return "bad_signature";

  const payloadB64 = Buffer.from(rawBody, "utf8").toString("base64url");
  const signingInput = `${headerB64}.${Buffer.from(`${timestamp}.${payloadB64}`, "utf8").toString("base64url")}`;
  const valid = crypto.verify(null, Buffer.from(signingInput), publicKey, Buffer.from(signatureB64, "base64url"));
  return valid ? "ok" : "bad_signature";
}

export default async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405);

  const rawBody = await req.text();
  let reason;
  try {
    reason = await verifyNeonWebhook(rawBody, req.headers);
  } catch (err) {
    console.error("Neon webhook verification error:", err?.message || err);
    reason = "jwks_error";
  }
  if (reason !== "ok") {
    /* Not recorded in the database: anyone can send an unsigned request here. */
    const diagnosis = classifyNeonWebhookReason(reason);
    console.warn(`OTP trace · Neon → WhatsApp delivery · FAILED · origin=${diagnosis.origin} · ${diagnosis.summary}${diagnosis.hint ? ` · hint: ${diagnosis.hint}` : ""}`);
    return json({ ok: false, error: "Invalid signature." }, 401);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ ok: false, error: "Invalid JSON." }, 400);
  }

  const eventType = payload.event_type
    || req.headers.get("neon-better-auth-event-type")
    || req.headers.get("x-neon-event-type")
    || "";
  if (eventType !== "send.otp") {
    return json({ ok: true, ignored: eventType || "unknown" });
  }

  const eventId = payload.event_id
    || req.headers.get("neon-better-auth-event-id")
    || req.headers.get("x-neon-event-id")
    || "";
  if (eventId) {
    if (handledEvents.has(eventId)) return json({ ok: true, duplicate: true });
    handledEvents.add(eventId);
  }

  const code = String(payload.event_data?.otp_code || payload.event_data?.otpCode || "");
  const phone = payload.user?.phone_number
    || payload.event_data?.phone_number
    || payload.event_data?.phoneNumber
    || "";
  if (!code || !phone) {
    /* Field names only: the event itself carries the code. */
    const fields = Object.keys(payload.event_data || {}).join(", ") || "none";
    await recordOtpTrace(buildTrace({
      stage: "neon_webhook", ok: false, origin: "neon",
      summary: "Neon's send.otp event has no code or phone number.",
      hint: `Fields received: ${fields}. If Neon renamed them, update this receiver.`,
      reason: "missing_code_or_phone", eventId: eventId || null,
    }));
    return json({ ok: false, error: "Missing code or phone number." }, 400);
  }

  const expiresSeconds = Number(payload.event_data?.expires_in || payload.event_data?.otp_expires_in || 300);
  const expiresMinutes = Number.isFinite(expiresSeconds) && expiresSeconds > 0
    ? Math.max(1, Math.round(expiresSeconds / 60))
    : 5;

  const result = await sendOtpMessage({
    channel: "whatsapp",
    destination: phone,
    name: payload.user?.name || "",
    code,
    expiresMinutes,
  });
  await recordOtpTrace(buildTrace({
    stage: "neon_webhook",
    ...classifySendResult(result),
    phone: maskPhone(phone),
    eventId: eventId || null,
  }));
  if (result.ok) return json({ ok: true, delivered: true });
  /* WhatsApp refused the code. Answer with an error, so Neon does not report
     the sign-in code request as successful. Forget the event id too, so a
     retry is really sent again instead of answered as a duplicate. A refused
     message is not delivered, so a retry should not give the guest a second
     code. The trace and /api/otp-diagnostics say which kind of refusal it was. */
  if (eventId) handledEvents.delete(eventId);
  return json({
    ok: false,
    delivered: false,
    error: "We could not send the code on WhatsApp. Please try again in a moment.",
  }, 502);
};
