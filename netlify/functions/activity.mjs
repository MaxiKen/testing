/* /api/activity — the activity log.

   POST: record one event (login, search, apartment viewed, booking, payment…).
         Public, because a guest who is not signed in still searched and still
         looked at an apartment. If they happen to be signed in, the session is
         read and attached, so "user" is filled in without the browser having to
         claim who it is.
   GET:  the admin table. Admin only, filtered and paginated in SQL so a year of
         events does not travel to the browser — and answered in a single query.
   DELETE: housekeeping — clear entries older than a date.

   What is never stored: passwords, tokens, card data. Only the event, a short
   human sentence, the path, and the signed-in user's email/name.

   What is never returned: a bare gateway error. This endpoint used to make seven
   database round trips in a row before it answered (three CREATE statements, the
   session lookup, a profile query, the rows, the counts). From a cold start that
   could pass the function's 10-second limit, and a killed function is an empty
   `502` — which the panel could only show as "Request failed (502)", retry after
   retry. Now the schema is created once per instance, the rows and the summary
   come back together, the session check has a deadline, and every path ends in
   JSON with a sentence. */
import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { getSession } from "./_lib/auth.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import {
  TYPES,
  TYPE_KEYS,
  ensureActivityReady,
  normaliseEvent,
  query,
  readActivity,
  recordActivity,
  toActivityRow,
} from "./_lib/activity.mjs";

/* How long the session check may take before we answer "try again" instead of
   letting the platform kill the function. */
const AUTH_TIMEOUT_MS = 6000;

export default async (req) => {
  try {
    return await handle(req);
  } catch (err) {
    /* An uncaught throw becomes an empty 502 on Netlify. A JSON error keeps the
       page's own message and its retry button meaningful. */
    console.error("activity: unhandled", err);
    return json(
      { ok: false, error: "The activity log is temporarily unavailable. Please try again.", code: "activity_unhandled" },
      500
    );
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

  /* Reads are checked before any data is touched: an unauthenticated GET must be
     refused without the function reading anybody's activity. */
  const isRead = req.method === "GET" || req.method === "DELETE";
  if (!isRead && req.method !== "POST") return badRequest("Method not allowed.", 405);

  /* Reads are authorised before anything else, and before the database is even
     opened: an unauthenticated GET must be refused without the function reading
     anybody's activity. */
  if (isRead) {
    let admin;
    try {
      admin = await withTimeout(requireAdminQuietly(req), AUTH_TIMEOUT_MS);
    } catch (err) {
      console.error("activity: admin check failed", err?.message || err);
      return json(
        { ok: false, error: "We could not check your session just now. Please try again.", code: "activity_auth" },
        503
      );
    }
    if (admin.error) return admin.error;
  }

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    return json(
      { ok: false, error: "The activity log is not configured yet (DATABASE_URL is missing).", code: "activity_no_database" },
      503
    );
  }
  const sql = neon(dbUrl);

  /* One schema check per instance. A failure here is not fatal for a read —
     readActivity() creates the table if it turns out to be missing. */
  await ensureActivityReady(sql).catch(() => {});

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
    const session = await withTimeout(getSession(req), 4000);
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
  const filter = {
    type: String(url.searchParams.get("type") || "").trim().toLowerCase(),
    q: String(url.searchParams.get("q") || "").trim(),
    from: String(url.searchParams.get("from") || "").trim(),
    to: String(url.searchParams.get("to") || "").trim(),
    limit: url.searchParams.get("limit"),
    offset: url.searchParams.get("offset"),
  };

  if (filter.type && filter.type !== "all" && !TYPE_KEYS.includes(filter.type)) {
    return badRequest("Unknown activity type filter.");
  }

  try {
    const { rows, summary, limit, offset } = await readActivity(sql, filter);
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
      limit,
      offset,
    });
  } catch (err) {
    return databaseError("activity_read", err);
  }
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
    const removed = await query(sql, "DELETE FROM activity_log WHERE created_at < $1::date RETURNING id", [before], {
      retries: 0,
    });
    return json({ ok: true, deleted: removed.length });
  } catch (err) {
    return databaseError("activity_clear", err);
  }
}

/* The owner sees a sentence; the log keeps the detail. Error messages can carry
   host names, so they are logged, never returned. */
function databaseError(code, err) {
  console.error(`activity: ${code}`, err);
  return json(
    {
      ok: false,
      error: "The activity log could not be read. Try again in a moment.",
      code,
    },
    503
  );
}

/* A promise with a deadline, so a slow dependency cannot hold the function open
   until the platform kills it. */
async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/* Imported lazily so the POST path (which must stay cheap) never pays for the
   admin check. */
async function requireAdminQuietly(req) {
  const { requireAdmin } = await import("./_lib/auth.mjs");
  return requireAdmin(req);
}
