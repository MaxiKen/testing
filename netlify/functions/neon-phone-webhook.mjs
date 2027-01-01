import crypto from "node:crypto";
import { getAuthConfig, json } from "./_lib/env.mjs";
import { sendOtpMessage } from "./_lib/notifications.mjs";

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

async function verifyNeonWebhook(rawBody, headers) {
  const pick = (...names) => names.map(name => headers.get(name)).find(Boolean) || "";
  const signature = pick("neon-better-auth-signature", "x-neon-signature");
  const kid = pick("neon-better-auth-signature-kid", "x-neon-signature-kid");
  const timestamp = pick("neon-better-auth-timestamp", "x-neon-timestamp");
  if (!signature || !kid || !timestamp) return false;
  const tsMs = Number(timestamp);
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) return false;

  const { baseUrl } = getAuthConfig();
  if (!baseUrl) return false;

  if (!jwksCache) jwksCache = await fetchJwks(baseUrl);
  let jwk = (jwksCache.keys || []).find(key => key.kid === kid);
  if (!jwk) {
    jwksCache = await fetchJwks(baseUrl);
    jwk = (jwksCache.keys || []).find(key => key.kid === kid);
  }
  if (!jwk) return false;

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const [headerB64, emptyPayload, signatureB64] = signature.split(".");
  if (emptyPayload !== "" || !headerB64 || !signatureB64) return false;

  const payloadB64 = Buffer.from(rawBody, "utf8").toString("base64url");
  const signingInput = `${headerB64}.${Buffer.from(`${timestamp}.${payloadB64}`, "utf8").toString("base64url")}`;
  return crypto.verify(null, Buffer.from(signingInput), publicKey, Buffer.from(signatureB64, "base64url"));
}

export default async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405);

  const rawBody = await req.text();
  let verified = false;
  try {
    verified = await verifyNeonWebhook(rawBody, req.headers);
  } catch (err) {
    console.error("Neon webhook verification error:", err?.message || err);
  }
  if (!verified) return json({ ok: false, error: "Invalid signature." }, 401);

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
    console.error("Neon send.otp webhook missing code/phone:", JSON.stringify(payload.event_data || {}));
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
  if (!result.ok) {
    /* Still answer 200: Neon retries blocking webhooks only a few times
       inside ~15s, and a delivery problem here means WhatsApp sending is
       not configured yet (see docs/phone-auth.md) — retrying cannot fix
       that, but the failure is logged for the owner to see. */
    console.error("Neon OTP WhatsApp delivery failed:", result.error || result.reason || "unknown");
  } else {
    /* Meta acceptance is not handset delivery: keep the wamid and pacing
       status so a missing code can be matched to the status webhook. */
    console.log(
      "Neon OTP WhatsApp accepted:",
      result.id || "no-wamid",
      result.messageStatus || "accepted",
    );
  }
  return json({ ok: true, delivered: Boolean(result.ok) });
};
