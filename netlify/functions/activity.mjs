/* /api/activity — the activity log.

   POST: record one event (login, search, apartment viewed, booking, payment…).
         Public, because a guest who is not signed in still searched and still
         looked at an apartment. If they happen to be signed in, the session is
         read and attached, so "user" is filled in without the browser having to
         claim who it is.
   GET:  the admin table. Admin only, filtered and paginated in SQL so a year of
         events does not travel to the browser.

   What is never stored: passwords, tokens, card data. Only the event, a short
   human sentence, the path, and the signed-in user's email/name. */
import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { getSession } from "./_lib/auth.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import {
  TYPES,
  TYPE_KEYS,
  ensureActivityTable,
  normaliseEvent,
  toActivityRow,
  recordActivity,
} from "./_lib/activity.mjs";

const MAX_LIMIT = 200;

export default async (req) => {
  /* A busy page can log a search and a view at once, so the write limit is
     generous — but not unlimited, and never from another site. */
  const limited = rateLimit(req, {
    name: "activity",
    limit: 120,
    windowMs: 60 * 1000,
    message: "Too many events. Please slow down.",
  });
  if (limited) return limited;

  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  /* Reads are checked before the database is touched: an unauthenticated GET
     must be refused without the function creating tables or opening a
     connection on someone else's behalf. */
  if (req.method === "GET" || req.method === "DELETE") {
    const admin = await requireAdminQuietly(req);
    if (admin.error) return admin.error;
  } else if (req.method !== "POST") {
    return badRequest("Method not allowed.", 405);
  }

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);

  const sql = neon(dbUrl);
  try {
    await ensureActivityTable(sql);
  } catch (err) {
    console.error(err);
    return badRequest("Could not reach the activity log.", 500);
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => null);
    const event = normaliseEvent(body || {});
    if (!event) {
      return badRequest(`Unknown activity type. Use one of: ${TYPE_KEYS.join(", ")}.`);
    }

    /* The signed-in user, when there is one, is the truth — never the body. */
    let actor = { id: null, email: "", name: "" };
    try {
      const session = await getSession(req);
      if (session?.user) {
        actor = {
          id: session.user.id || null,
          email: String(session.user.email || "").toLowerCase(),
          name: session.user.name || "",
        };
      }
    } catch { /* anonymous event */ }

    /* Guests may send their own name/email only for events that are about them
       (a newsletter sign-up or a contact message), never to impersonate a user. */
    const allowSelfIdentity = event.type === "newsletter" || event.type === "enquiry";
    const stored = await recordActivity(sql, {
      ...event,
      actorId: actor.id || (allowSelfIdentity ? event.actorId : null),
      actorEmail: actor.email || (allowSelfIdentity ? event.actorEmail : null),
      actorName: actor.name || (allowSelfIdentity ? event.actorName : null),
    });

    if (!stored) return badRequest("That event could not be recorded.", 400);
    return json({ ok: true }, 201);
  }

  if (req.method === "GET") {
    /* Reading the log is admin-only (checked above): it lists who visited and
       who paid. */
    const url = new URL(req.url);
    const type = String(url.searchParams.get("type") || "").trim().toLowerCase();
    const q = String(url.searchParams.get("q") || "").trim();
    const from = String(url.searchParams.get("from") || "").trim();
    const to = String(url.searchParams.get("to") || "").trim();
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number(url.searchParams.get("limit")) || 50));
    const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);

    if (type && type !== "all" && !TYPE_KEYS.includes(type)) {
      return badRequest("Unknown activity type filter.");
    }

    const rows = await sql`
      SELECT * FROM activity_log
      WHERE (${type === "" || type === "all"} OR type = ${type})
        AND (${q === ""} OR detail ILIKE ${"%" + q + "%"}
             OR COALESCE(actor_email, '') ILIKE ${"%" + q + "%"}
             OR COALESCE(actor_name, '') ILIKE ${"%" + q + "%"})
        AND (${from === ""} OR created_at >= ${from}::date)
        AND (${to === ""} OR created_at < (${to}::date + INTERVAL '1 day'))
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const totals = await sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE type = 'login')::int AS logins,
        COUNT(*) FILTER (WHERE type = 'search')::int AS searches,
        COUNT(*) FILTER (WHERE type = 'payment')::int AS payments,
        COUNT(*) FILTER (WHERE type = 'view')::int AS views
      FROM activity_log
      WHERE (${type === "" || type === "all"} OR type = ${type})
        AND (${q === ""} OR detail ILIKE ${"%" + q + "%"}
             OR COALESCE(actor_email, '') ILIKE ${"%" + q + "%"}
             OR COALESCE(actor_name, '') ILIKE ${"%" + q + "%"})
        AND (${from === ""} OR created_at >= ${from}::date)
        AND (${to === ""} OR created_at < (${to}::date + INTERVAL '1 day'))
    `;

    return json({
      ok: true,
      rows: rows.map(toActivityRow),
      total: totals[0]?.total ?? 0,
      summary: {
        logins: totals[0]?.logins ?? 0,
        searches: totals[0]?.searches ?? 0,
        payments: totals[0]?.payments ?? 0,
        views: totals[0]?.views ?? 0,
      },
      types: TYPES,
      limit,
      offset,
    });
  }

  if (req.method === "DELETE") {
    /* Housekeeping: the owner can clear entries older than a date. */
    const url = new URL(req.url);
    const before = String(url.searchParams.get("before") || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(before)) {
      return badRequest("Provide ?before=YYYY-MM-DD — the entries to delete must end before that day.");
    }
    const removed = await sql`DELETE FROM activity_log WHERE created_at < ${before}::date RETURNING id`;
    return json({ ok: true, deleted: removed.length });
  }

  return badRequest("Method not allowed.", 405);
};

/* Imported lazily so the POST path (which must stay cheap) never pays for the
   admin check. */
async function requireAdminQuietly(req) {
  const { requireAdmin } = await import("./_lib/auth.mjs");
  return requireAdmin(req);
}
