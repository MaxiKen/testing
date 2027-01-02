import { neon } from "@neondatabase/serverless";
import { getAuthConfig, getDatabaseUrl, getEmailConfig, getSendchampConfig, getStorageConfig, json } from "./_lib/env.mjs";

export default async () => {
  const dbUrl = getDatabaseUrl();
  const auth = getAuthConfig();
  const storage = getStorageConfig();
  const sendchamp = getSendchampConfig();
  const email = getEmailConfig();

  let dbConnected = false;
  let dbError = null;
  if (dbUrl) {
    try {
      const sql = neon(dbUrl);
      await sql`SELECT 1 AS ok`;
      dbConnected = true;
    } catch (err) {
      /* Log it, never return it: connection errors can contain host names. */
      console.error("health: postgres check failed", err);
      dbError = true;
    }
  }

  return json({
    ok: true,
    services: {
      postgres: {
        configured: Boolean(dbUrl),
        connected: dbConnected,
        ...(dbError ? { error: "unreachable" } : {}),
      },
      auth: {
        configured: Boolean(auth.baseUrl && auth.jwksUrl),
      },
      objectStorage: {
        configured: Boolean(storage.accessKeyId && storage.secretAccessKey && storage.endpoint),
        bucket: storage.bucket,
      },
      /* Flags only — never the key itself. `validationConfigured` is what the
         "is this number on WhatsApp" check needs; `messagingConfigured` is what
         sending a code or a booking message needs (key + activated sender);
         `smsConfigured` is the fallback channel. */
      sendchamp: {
        validationConfigured: sendchamp.validationConfigured,
        messagingConfigured: sendchamp.messagingConfigured,
        smsConfigured: sendchamp.smsConfigured,
        templates: {
          otp: Boolean(sendchamp.templates.otp),
          bookingCreated: Boolean(sendchamp.templates.bookingCreated),
          paymentConfirmed: Boolean(sendchamp.templates.paymentConfirmed),
          bookingCancelled: Boolean(sendchamp.templates.bookingCancelled),
          stay: Boolean(sendchamp.templates.stay || sendchamp.templates.checkIn || sendchamp.templates.checkOut),
        },
      },
      /* Brevo is a placeholder until BREVO_API_KEY is set in Netlify. */
      email: {
        configured: email.configured,
      },
    },
  });
};
