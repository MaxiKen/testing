/* /api/activity — the activity log.

   POST: record one event (login, search, apartment viewed, booking, payment…).
         Public, because a guest who is not signed in still searched and still
         looked at an apartment. If they happen to be signed in, the session is
         read and attached, so "user" is filled in without the browser having to
         claim who it is.
   GET:  the admin table. Admin only, filtered and paginated in SQL so a year of
         events does not travel to the browser, and answered in **one** query.
   DELETE: housekeeping — clear entries older than a date.

   What is never stored: passwords, tokens, card data. Only the event, a short
   human sentence, the path, and the signed-in user's email/name.

   What is never returned: a bare gateway error. Every path here ends in JSON,
   because "Request failed (502)" tells the owner nothing and cannot be retried
   usefully by the page. */
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { getSession } from "./_lib/auth.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import { getSql, query, queryWithSchema, withTimeout } from "./_lib/db.mjs";
import {
  TYPES,
  TYPE_KEYS,
  buildCountQuery,
  buildListQuery,
  ensureActivityReady,
  normaliseEvent,
  recordActivity,
  summarise,
  toActivityRow,
} from "./_lib/activity.mjs";

export default async (req) => {
  try {
    return await handle(req);
  } catch (err) {
    /* The platform would turn this into a 502 with an empty body. A JSON error
       keeps the page's own message ("The log could not be read") and its retry
       button useful. */
    console.error("activity: unhandled", err);
    return json({ ok: false, error: "The activity log is temporarily unavailable. Please try again.", code: "activity_unhandled" }, 500);
  }
};

async function handle(req) {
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
     connection on someone else's behalf. The check itself is bounded, so a slow
     auth service cannot hold the function open until the platform 502s it. */
  if (req.method === "GET" || req.method === "DELETE") {
    let admin;
    try {
      admin = await withTimeout(requireAdminQuietly(req), 6000, "admin check");
    } catch (err) {
      console.error("activity: admin check failed", err?.message || err);
      return json({ ok: false, error: "We could not check your session just now. Please try again.", code: "activity_auth" }, 503);
    }
    if (admin.error) return admin.error;
  } else if (req.method !== "POST") {
    return badRequest("Method not allowed.", 405);
  }

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    return json({ ok: false, error: "The activity log is not configured yet (DATABASE_URL is missing).", code: "activity_no_database" }, 503);
  }
  const sql = getSql(dbUrl);

  if (req.method === "POST") return recordOne(req, sql);
  if (req.method === "GET") return list(req, sql);
  return clear(req, sql);
}

/* ---------- POST ---------- */

async function recordOne(req, sql) {
  const body = await req.json().catch(() => null);
  const event = normaliseEvent(body || {});
  if (!event) {
    return badRequest(`Unknown activity type. Use one of: ${TYPE_KEYS.join(", ")}.`);
  }

  /* The signed-in user, when there is one, is the truth — never the body. */
  let actor = { id: null, email: "", name: "" };
  try {
    const session = await withTimeout(getSession(req), 4000, "session read");
    if (session?.user) {
      actor = {
        id: session.user.id || null,
        email: String(session.user.email || "").toLowerCase(),
        name: session.user.name || "",
      };
    }
  } catch { /* anonymous event — the event still matters */ }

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

/* ---------- GET ---------- */

async function list(req, sql) {
  const url = new URL(req.url);
  const wanted = {
    type: String(url.searchParams.get("type") || "").trim().toLowerCase(),
    q: String(url.searchParams.get("q") || "").trim(),
    from: String(url.searchParams.get("from") || "").trim(),
    to: String(url.searchParams.get("to") || "").trim(),
  };

  if (wanted.type && wanted.type !== "all" && !TYPE_KEYS.includes(wanted.type)) {
    return badRequest("Unknown activity type filter.");
  }

  const base = buildListQuery({
    ...wanted,
    limit: url.searchParams.get("limit"),
    offset: url.searchParams.get("offset"),
  });
  const ensure = () => ensureActivityReady(sql);

  try {
    await ensure();
    const rows = await queryWithSchema(sql, base.text, base.params, ensure);

    /* Past the end of the log there is no row to carry the window counts, so the
       total is counted once — only in that case. */
    let total = 0;
    if (!rows.length) {
      const counted = buildCountQuery(wanted);
      const [row] = await query(sql, counted.text, counted.params);
      total = Number(row?.total || 0);
    }

    const summary = summarise(rows, total);
    return json({
      ok: true,
      rows: rows.map(toActivityRow),
      total: summary.total,
      summary: {
        logins: summary.logins,
        searches: summary.searches,
        payments: summary.payments,
        views: summary.views,
      },
      types: TYPES,
      limit: base.limit,
      offset: base.offset,
    });
  } catch (err) {
    return databaseError("activity_read", err);
  }
}

/* The owner sees a sentence; the log keeps the detail. A DB error message can
   contain host names, so it is logged and not returned. */
function databaseError(code, err) {
  console.error(`activity: ${code}`, err);
  return json(
    {
      ok: false,
      error: "The activity log could not be read. Try again in a moment — if it keeps failing, run a connection check.",
      code,
    },
    503
  );
}

/* ---------- DELETE ---------- */

async function clear(req, sql) {
  const url = new URL(req.url);
  const before = String(url.searchParams.get("before") || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(before)) {
    return badRequest("Provide ?before=YYYY-MM-DD — the entries to delete must end before that day.");
  }
  try {
    await ensureActivityReady(sql);
    const removed = await query(sql, "DELETE FROM activity_log WHERE created_at < $1::date RETURNING id", [before], { retries: 0 });
    return json({ ok: true, deleted: removed.length });
  } catch (err) {
    return databaseError("activity_clear", err);
  }
}

/* Imported lazily so the POST path (which must stay cheap) never pays for the
   admin check. */
async function requireAdminQuietly(req) {
  const { requireAdmin } = await import("./_lib/auth.mjs");
  return requireAdmin(req);
}
