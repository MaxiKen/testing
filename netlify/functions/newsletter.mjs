/* Newsletter sign-ups.
   The footer form used to only show a thank-you message; this stores the address
   so the owner actually has a list. GET is admin-only and returns the list. */
import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import { isEmail, normalizeEmail } from "./_lib/validate.mjs";
import { recordActivity } from "./_lib/activity.mjs";

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      email TEXT PRIMARY KEY,
      source TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export default async (req) => {
  /* Writes keep the strict limit; reads (the admin subscriber list, fetched
     on every panel load) get their own generous bucket — sharing one tight
     budget made the list fail after a few panel opens, like reviews did. */
  const isWrite = String(req.method || "GET").toUpperCase() !== "GET";
  const limited = rateLimit(req, isWrite
    ? { name: "newsletter:write", limit: 5, windowMs: 10 * 60 * 1000 }
    : { name: "newsletter:read", limit: 120, windowMs: 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);
  const sql = neon(dbUrl);

  try {
    if (req.method === "POST") {
      /* Validate before touching the database: a typo costs nothing. */
      const body = await req.json().catch(() => null);
      const email = normalizeEmail(body?.email);
      if (!isEmail(email)) {
        return badRequest("Please enter a valid email address.");
      }
      await ensureTable(sql);
      const source = String(body?.source || "").slice(0, 60) || null;
      const rows = await sql`
        INSERT INTO newsletter_subscribers (email, source)
        VALUES (${email}, ${source})
        ON CONFLICT (email) DO NOTHING
        RETURNING email
      `;
      if (rows.length) {
        await recordActivity(sql, {
          type: "newsletter",
          detail: `Newsletter sign-up · ${email}`,
          path: "/",
          actorEmail: email,
          meta: { source },
        });
      }
      return json({ ok: true, alreadySubscribed: rows.length === 0 });
    }

    await ensureTable(sql);

    if (req.method === "GET") {
      const admin = await requireAdmin(req);
      if (admin.error) return admin.error;
      const rows = await sql`SELECT email, source, created_at FROM newsletter_subscribers ORDER BY created_at DESC`;
      return json({ ok: true, count: rows.length, subscribers: rows });
    }

    if (req.method === "DELETE") {
      const admin = await requireAdmin(req);
      if (admin.error) return admin.error;
      const url = new URL(req.url);
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();
      if (!email) return badRequest("Provide ?email=... to unsubscribe.");
      await sql`DELETE FROM newsletter_subscribers WHERE email = ${email}`;
      return json({ ok: true, removed: email });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    console.error(err);
    return badRequest("Could not save that right now.", 500);
  }
};
