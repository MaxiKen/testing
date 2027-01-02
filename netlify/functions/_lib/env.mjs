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

/* Default template *names* are gone: Sendchamp identifies a template by the
   UUID shown in its dashboard, so every template is configured explicitly with
   SENDCHAMP_TEMPLATE_*. An unset code makes that message fall back to plain
   text (deliverable only inside the 24-hour window), which is the same graceful
   degradation the Meta client used to have. */

/* Sendchamp settings. Only the API key is needed for number validation; sending
   additionally needs the activated WhatsApp sender and a template code for
   whatever is being sent. Everything stays unset (and sending stays a quiet
   no-op) until the owner funds the account and pastes the values in Netlify. */
export function getSendchampConfig(env = process.env) {
  const apiKey = env.SENDCHAMP_API_KEY || "";
  return {
    apiKey,
    baseUrl: (env.SENDCHAMP_BASE_URL || "https://api.sendchamp.com/api/v1").replace(/\/+$/, ""),
    /* The WhatsApp business number activated on Sendchamp, digits only. */
    whatsappSender: env.SENDCHAMP_WHATSAPP_SENDER || "",
    /* SMS: approved Sender ID, and the transactional (DND-reaching) route. */
    smsSender: env.SENDCHAMP_SMS_SENDER || "Sendchamp",
    smsRoute: env.SENDCHAMP_SMS_ROUTE || "dnd",
    /* Owner alerts and the "message us" number fallback. */
    ownerPhone: env.WHATSAPP_OWNER_PHONE || env.SENDCHAMP_OWNER_PHONE || "",
    templates: {
      otp: env.SENDCHAMP_TEMPLATE_OTP || "",
      bookingCreated: env.SENDCHAMP_TEMPLATE_BOOKING_CREATED || "",
      paymentConfirmed: env.SENDCHAMP_TEMPLATE_PAYMENT_CONFIRMED || "",
      bookingCancelled: env.SENDCHAMP_TEMPLATE_BOOKING_CANCELLED || "",
      checkIn: env.SENDCHAMP_TEMPLATE_CHECKIN || "",
      stay: env.SENDCHAMP_TEMPLATE_STAY || "",
      checkOut: env.SENDCHAMP_TEMPLATE_CHECKOUT || "",
    },
    validationConfigured: Boolean(apiKey),
    messagingConfigured: Boolean(apiKey && env.SENDCHAMP_WHATSAPP_SENDER),
    smsConfigured: Boolean(apiKey && env.SENDCHAMP_SMS_SENDER),
  };
}

/* Email notifications go through Brevo (placeholder until the owner's
   Brevo account is connected: API key + a verified sender). Like WhatsApp,
   email is a quiet no-op until configured, so bookings never depend on it.
   The sender defaults to the address the site already publishes; setting
   BREVO_SENDER_EMAIL to a @mosphat.com.ng mailbox is the end state. */
export function getEmailConfig(env = process.env) {
  const apiKey = env.BREVO_API_KEY || env.BREVO_API_TOKEN || "";
  const senderEmail = env.BREVO_SENDER_EMAIL || env.EMAIL_FROM || "mosphat@gmail.com";
  return {
    apiKey,
    senderEmail,
    senderName: env.BREVO_SENDER_NAME || "Mosphat Luxury Apartment",
    configured: Boolean(apiKey && senderEmail),
  };
}

export function getOtpKey(env = process.env) {
  return env.OTP_SIGNING_KEY || env.DATABASE_URL || "";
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
