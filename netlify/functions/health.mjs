import { getAuthConfig, getDatabaseUrl, getStorageConfig, json } from "./_lib/env.mjs";
import { getSql, withTimeout } from "./_lib/db.mjs";

/* The check itself must be quick: a health endpoint that hangs for ten seconds
   and returns a gateway error is worse than no health endpoint. */
const PING_TIMEOUT_MS = 3500;

export default async () => {
  const dbUrl = getDatabaseUrl();
  const auth = getAuthConfig();
  const storage = getStorageConfig();

  let dbConnected = false;
  let dbError = null;
  if (dbUrl) {
    try {
      const sql = getSql(dbUrl);
      await withTimeout(sql`SELECT 1 AS ok`, PING_TIMEOUT_MS, "database ping");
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
    },
  });
};
