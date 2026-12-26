/* Small, database-backed attempt limiter.
   Serverless functions run on many instances, so an in-memory counter would be
   useless — the window lives in Postgres instead. Only *failed* attempts are
   counted, so a guest who looks up their own booking is never penalised. */

const DEFAULTS = { limit: 10, windowMinutes: 10 };

export function clientIp(req) {
  const headers = req?.headers;
  const raw =
    headers?.get?.("x-nf-client-connection-ip") ||
    headers?.get?.("x-forwarded-for") ||
    headers?.get?.("client-ip") ||
    "";
  const first = String(raw).split(",")[0].trim();
  return first || "unknown";
}

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS lookup_attempts (
      key TEXT PRIMARY KEY,
      window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      failures INT NOT NULL DEFAULT 0
    )
  `;
}

/* Never throws: a limiter outage must not take the booking flow down. */
export async function tooManyFailures(sql, key, { limit = DEFAULTS.limit, windowMinutes = DEFAULTS.windowMinutes } = {}) {
  try {
    await ensureTable(sql);
    const rows = await sql`SELECT failures, window_start FROM lookup_attempts WHERE key = ${key} LIMIT 1`;
    if (!rows.length) return false;
    const started = new Date(rows[0].window_start).getTime();
    if (!Number.isFinite(started)) return false;
    if (Date.now() - started > windowMinutes * 60 * 1000) return false;
    return Number(rows[0].failures) >= limit;
  } catch (err) {
    console.error("rate-limit: check failed", err);
    return false;
  }
}

export async function recordFailure(sql, key, { windowMinutes = DEFAULTS.windowMinutes } = {}) {
  try {
    await ensureTable(sql);
    await sql`
      INSERT INTO lookup_attempts (key, window_start, failures)
      VALUES (${key}, NOW(), 1)
      ON CONFLICT (key) DO UPDATE SET
        failures = CASE
          WHEN lookup_attempts.window_start < NOW() - (${windowMinutes} || ' minutes')::interval THEN 1
          ELSE lookup_attempts.failures + 1
        END,
        window_start = CASE
          WHEN lookup_attempts.window_start < NOW() - (${windowMinutes} || ' minutes')::interval THEN NOW()
          ELSE lookup_attempts.window_start
        END
    `;
    /* Light housekeeping so the table cannot grow forever. */
    if (Math.random() < 0.05) {
      await sql`DELETE FROM lookup_attempts WHERE window_start < NOW() - INTERVAL '2 days'`;
    }
  } catch (err) {
    console.error("rate-limit: record failed", err);
  }
}

export function rateLimitMessage() {
  return "Too many attempts. Please wait a few minutes and try again, or message us on WhatsApp.";
}
