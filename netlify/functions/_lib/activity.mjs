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

/* Created lazily, once per function instance: the first event in a cold start
   makes the table, every event after it just inserts. */
let tableReady = false;

/* Write one event. Never throws: a log line is never more important than the
   booking, the payment or the page it came from. */
export async function recordActivity(sql, event) {
  const row = normaliseEvent(event);
  if (!row) return false;
  try {
    if (!tableReady) {
      await ensureActivityTable(sql);
      tableReady = true;
    }
    await sql`
      INSERT INTO activity_log (id, type, detail, path, actor_id, actor_email, actor_name, meta)
      VALUES (
        ${crypto.randomUUID()}, ${row.type}, ${row.detail}, ${row.path || null},
        ${row.actorId}, ${row.actorEmail}, ${row.actorName}, ${JSON.stringify(row.meta)}::jsonb
      )
    `;
    return true;
  } catch (err) {
    console.warn("activity log write failed:", err?.message || err);
    return false;
  }
}
