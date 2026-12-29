import { neon } from "@neondatabase/serverless";
import { getAuthConfig, getDatabaseUrl, getEmailConfig, getStorageConfig, getWhatsAppConfig, json } from "./_lib/env.mjs";

export default async () => {
  const dbUrl = getDatabaseUrl();
  const auth = getAuthConfig();
  const storage = getStorageConfig();
  const whatsapp = getWhatsAppConfig();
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
      /* Flags only — never the tokens themselves. `webhookConfigured` is
         what Meta's verify handshake needs; `messagingConfigured` is what
         sending booking notifications needs. */
      whatsapp: {
        webhookConfigured: whatsapp.webhookConfigured,
        messagingConfigured: whatsapp.messagingConfigured,
      },
      /* Brevo is a placeholder until BREVO_API_KEY is set in Netlify. */
      email: {
        configured: email.configured,
      },
    },
  });
};
