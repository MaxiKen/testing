/* Activity log: what guests actually did.

   The owner asked for "who logged in, what they searched, which apartment they
   looked at, who paid". This module holds the parts that must not drift: the
   list of event types, the shape of a row, and the one function that writes it.

   Rules:

   - Only the types in TYPES are accepted. A page cannot invent an event name, so
     the admin table can group reliably and a typo can never create a new column
     of junk.
   - Never store anything secret: no passwords, no tokens, no card data. The
     actor is an email address and a display name, which is what the owner needs
     to answer "who was this?".
   - Logging must never break the thing being logged. Every write goes through
     recordActivity(), which swallows its own errors.
   - Detail is a short human sentence ("Searched “2 bedroom mabushi”",
     "Viewed Executive Suite"), because that is the column the owner reads. */

import { ensureOnce, query } from "./db.mjs";

export const TYPES = {
  login: "Login",
  logout: "Logout",
  signup: "Sign-up",
  view: "Apartment viewed",
  search: "Search",
  booking: "Booking created",
  payment: "Payment",
  cancel: "Booking cancelled",
  newsletter: "Newsletter sign-up",
  enquiry: "Contact message",
};

export const TYPE_KEYS = Object.keys(TYPES);

/* How much of a search string or a note we keep. Long enough to be useful, short
   enough that the table stays a table. */
export const DETAIL_MAX = 300;

/* Trim, collapse whitespace and cut to length without splitting a surrogate pair
   in half (an emoji in an apartment name must not become a broken character). */
export function cleanText(value, max = DETAIL_MAX) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/* Returns the row to insert, or null when the event is not worth storing. */
export function normaliseEvent(input = {}) {
  const type = cleanText(input.type, 40).toLowerCase();
  if (!TYPE_KEYS.includes(type)) return null;

  const detail = cleanText(input.detail, DETAIL_MAX);
  const path = cleanText(input.path, 200);

  return {
    type,
    detail,
    path,
    actorId: cleanText(input.actorId, 80) || null,
    actorEmail: cleanText(input.actorEmail, 254).toLowerCase() || null,
    actorName: cleanText(input.actorName, 120) || null,
    meta: input.meta && typeof input.meta === "object" ? input.meta : {},
  };
}

/* The public shape of a row, so the admin table and the tests agree. */
export function toActivityRow(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    type: row.type,
    typeLabel: TYPES[row.type] || row.type,
    detail: row.detail || "",
    path: row.path || "",
    actor: {
      id: row.actor_id || null,
      email: row.actor_email || "",
      name: row.actor_name || "",
    },
    meta: row.meta || {},
  };
}

/* Creates the table and its two indexes. Run once per instance through
   ensureOnce() — never on every request: a second round trip per event is the
   difference between a page that paints and a page that spins. */
export async function ensureActivityTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS activity_log (
      id TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      type TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      path TEXT,
      actor_id TEXT,
      actor_email TEXT,
      actor_name TEXT,
      meta JSONB NOT NULL DEFAULT '{}'::jsonb
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS activity_log_created_at_idx ON activity_log (created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS activity_log_type_idx ON activity_log (type, created_at DESC)`;
}

/* The table is created at most once per instance, and reads/writes share that
   one promise (see _lib/db.mjs). */
function ready(sql) {
  return ensureOnce("activity_log", () => ensureActivityTable(sql));
}

/* Write one event. Never throws: a log line is never more important than the
   booking, the payment or the page it came from. */
export async function recordActivity(sql, event) {
  const row = normaliseEvent(event);
  if (!row) return false;
  try {
    await ready(sql);
    await query(
      sql,
      `INSERT INTO activity_log (id, type, detail, path, actor_id, actor_email, actor_name, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        crypto.randomUUID(),
        row.type,
        row.detail,
        row.path || null,
        row.actorId,
        row.actorEmail,
        row.actorName,
        JSON.stringify(row.meta),
      ],
      /* Never retried: a repeated INSERT would show the guest twice. */
      { retries: 0 }
    );
    return true;
  } catch (err) {
    console.warn("activity log write failed:", err?.message || err);
    return false;
  }
}

/* ---------- reading it ----------

   The admin table asked for four columns and filters, and it is read on a phone
   on a Nigerian mobile network, so the whole page — rows, total and the summary
   counts — comes back in **one** statement. COUNT(*) OVER () is computed on the
   filtered set before LIMIT, so a second query for the total is pure latency.

   The SQL is built here, as $1/$2 placeholders, because it is the part that is
   easiest to get subtly wrong and the easiest to test on its own: no empty
   string is ever compared or cast to a date, so an unfiltered request cannot
   fail with `invalid input syntax for type date: ""`. */

export const MAX_LIMIT = 200;
export const MAX_OFFSET = 1_000_000;

/* A real calendar date, not merely four digits and two dashes: "2026-13-45"
   would reach Postgres as a cast error, so it is refused here instead. */
function isDate(value) {
  const text = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

function filters({ type = "", q = "", from = "", to = "" } = {}) {
  const params = [];
  const add = value => {
    params.push(value);
    return `$${params.length}`;
  };
  const clauses = [];

  const cleanType = String(type || "").trim().toLowerCase();
  if (cleanType && cleanType !== "all" && TYPE_KEYS.includes(cleanType)) {
    clauses.push(`type = ${add(cleanType)}`);
  }

  const term = String(q || "").trim().slice(0, 100);
  if (term) {
    /* One parameter, three columns: the same $n is reused, which Postgres
       allows and which keeps the statement short. */
    const like = add(`%${term}%`);
    clauses.push(`(detail ILIKE ${like} OR COALESCE(actor_email, '') ILIKE ${like} OR COALESCE(actor_name, '') ILIKE ${like})`);
  }

  if (isDate(from)) clauses.push(`created_at >= ${add(from)}::date`);
  if (isDate(to)) clauses.push(`created_at < (${add(to)}::date + INTERVAL '1 day')`);

  return { params, where: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "" };
}

function clampLimit(value) {
  const limit = Number(value);
  if (!Number.isFinite(limit) || limit <= 0) return 50;
  return Math.min(MAX_LIMIT, Math.floor(limit));
}

function clampOffset(value) {
  const offset = Number(value);
  if (!Number.isFinite(offset) || offset <= 0) return 0;
  return Math.min(MAX_OFFSET, Math.floor(offset));
}

export function buildListQuery({ type, q, from, to, limit, offset } = {}) {
  const { params, where } = filters({ type, q, from, to });
  const take = clampLimit(limit);
  const skip = clampOffset(offset);

  const text = `
    SELECT id, created_at, type, detail, path, actor_id, actor_email, actor_name, meta,
      COUNT(*) OVER () AS total_count,
      COUNT(*) FILTER (WHERE type = 'login') OVER () AS login_count,
      COUNT(*) FILTER (WHERE type = 'search') OVER () AS search_count,
      COUNT(*) FILTER (WHERE type = 'payment') OVER () AS payment_count,
      COUNT(*) FILTER (WHERE type = 'view') OVER () AS view_count
    FROM activity_log
    ${where}
    ORDER BY created_at DESC
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
  `;

  return { text, params: [...params, take, skip], limit: take, offset: skip };
}

/* Only used when the requested page is past the end of the log, where the
   window count above has no row to report on. */
export function buildCountQuery({ type, q, from, to } = {}) {
  const { params, where } = filters({ type, q, from, to });
  return {
    text: `SELECT COUNT(*)::int AS total FROM activity_log ${where}`,
    params,
  };
}

export function summarise(rows, total = 0) {
  const head = rows[0] || {};
  return {
    total: Number(head.total_count ?? total ?? 0),
    logins: Number(head.login_count ?? 0),
    searches: Number(head.search_count ?? 0),
    payments: Number(head.payment_count ?? 0),
    views: Number(head.view_count ?? 0),
  };
}

export { ready as ensureActivityReady };
