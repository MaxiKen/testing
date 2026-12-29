/* Shared environment & response helpers for Netlify Functions.
   Supports NEON_AWS_* (Netlify, where AWS_* is reserved) and falls back
   to AWS_* for local development with .env.local. */

export function getDatabaseUrl() {
  return process.env.DATABASE_URL || "";
}

export function getAuthConfig() {
  return {
    baseUrl: (process.env.NEON_AUTH_BASE_URL || "").replace(/\/+$/, ""),
    jwksUrl: process.env.NEON_AUTH_JWKS_URL || "",
  };
}

export function getStorageConfig() {
  return {
    accessKeyId: process.env.NEON_AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.NEON_AWS_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || "",
    region: process.env.NEON_AWS_REGION || process.env.AWS_REGION || "us-east-1",
    endpoint: process.env.NEON_AWS_ENDPOINT_URL_S3 || process.env.AWS_ENDPOINT_URL_S3 || "",
    bucket: process.env.NEON_STORAGE_BUCKET || "uploads",
  };
}

/* Default template names approved in Meta Business Settings → WhatsApp →
   Message templates. Env vars override them when the owner names templates
   differently; the parameters each template takes are fixed in
   _lib/whatsapp.mjs (see docs/whatsapp.md for the exact copy to approve). */
export const WHATSAPP_DEFAULT_TEMPLATES = {
  bookingCreated: "booking_created",
  paymentConfirmed: "payment_confirmed",
  bookingCancelled: "booking_cancelled",
};

/* WhatsApp Cloud API settings. Only the verify token is needed to pass Meta's
   webhook check; sending additionally needs a permanent access token and the
   phone-number ID from the Meta app. Everything WhatsApp stays unset (and
   sending stays a quiet no-op) until the owner fills these in Netlify. */
export function getWhatsAppConfig(env = process.env) {
  const verifyToken = env.WHATSAPP_VERIFY_TOKEN || "";
  const accessToken = env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_TOKEN || "";
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID || "";
  return {
    verifyToken,
    appSecret: env.WHATSAPP_APP_SECRET || "",
    accessToken,
    phoneNumberId,
    businessAccountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    apiVersion: env.WHATSAPP_GRAPH_API_VERSION || env.WHATSAPP_API_VERSION || "v23.0",
    ownerPhone: env.WHATSAPP_OWNER_PHONE || env.WHATSAPP_OWNER_NUMBER || "",
    templateLanguage: env.WHATSAPP_TEMPLATE_LANGUAGE || "en_US",
    templates: {
      bookingCreated: env.WHATSAPP_TEMPLATE_BOOKING_CREATED || WHATSAPP_DEFAULT_TEMPLATES.bookingCreated,
      paymentConfirmed: env.WHATSAPP_TEMPLATE_PAYMENT_CONFIRMED || WHATSAPP_DEFAULT_TEMPLATES.paymentConfirmed,
      bookingCancelled: env.WHATSAPP_TEMPLATE_BOOKING_CANCELLED || WHATSAPP_DEFAULT_TEMPLATES.bookingCancelled,
    },
    webhookConfigured: Boolean(verifyToken),
    messagingConfigured: Boolean(accessToken && phoneNumberId),
  };
}

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function badRequest(message, status = 400) {
  return json({ ok: false, error: message }, status);
}
