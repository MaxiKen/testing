import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { lagosToday, expandNights } from "./_lib/dates.mjs";
import { TAKES_NIGHTS } from "./bookings.mjs";
import { rateLimit } from "./_lib/guard.mjs";

/* Live availability: the nights the owner blocked by hand plus the nights taken
   by confirmed or in-progress bookings. This is the single source of truth —
   the calendar, the "Book now" check and the listing's date filter all read
   from here, so the browser can never decide a night is free while the server
   knows it is taken.

   Two ways to ask:
     GET /api/availability?apartmentId=X            → one apartment
     GET /api/availability?apartmentIds=a,b,c       → the listing filter (≤40)
   Both answer with the same shape so the client has one code path. */

const MAX_MANY = 40;

const expandRange = expandNights;

/* Admin blocks are typed as a single day ("2026-01-01") or a range
   ("2026-01-01:2026-01-05", ":" or "-"). Anything unparseable is ignored rather
   than guessed at. */
function addAdminBlocks(set, list) {
  if (!Array.isArray(list)) return;
  for (const item of list) {
    const value = String(item || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) { set.add(value); continue; }
    const range = value.match(/^(\d{4}-\d{2}-\d{2})\s*[:\-]\s*(\d{4}-\d{2}-\d{2})$/);
    if (range) expandRange(range[1], range[2]).forEach(d => set.add(d));
  }
}

function blockedFromApartment(row) {
  const set = new Set();
  addAdminBlocks(set, row?.data?.blockedDates);
  return set;
}

export default async (req) => {
  if (req.method !== "GET") return badRequest("Method not allowed.", 405);

  /* Public, but it runs two queries: enough for a real guest, not for a loop. */
  const limited = rateLimit(req, { name: "availability", limit: 120, windowMs: 60 * 1000 });
  if (limited) return limited;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);

  const url = new URL(req.url);
  const single = (url.searchParams.get("apartmentId") || "").trim();
  const many = (url.searchParams.get("apartmentIds") || "")
    .split(",")
    .map(id => id.trim())
    .filter(Boolean);

  if (!single && !many.length) {
    return badRequest("Provide ?apartmentId=... or ?apartmentIds=a,b,c to check availability.");
  }
  if (many.length > MAX_MANY) {
    return badRequest(`Check at most ${MAX_MANY} apartments at a time.`);
  }

  const ids = single ? [single] : [...new Set(many)];
  const sql = neon(dbUrl);

  try {
    const blocked = new Map(ids.map(id => [id, new Set()]));

    /* 1. Nights the owner blocked offline, stored on the apartment. */
    const aptRows = await sql`SELECT id, data FROM apartments WHERE id = ANY(${ids})`;
    for (const row of aptRows) {
      const set = blockedFromApartment(row);
      const target = blocked.get(row.id);
      if (target) set.forEach(d => target.add(d));
    }

    /* 2. Nights taken by a booking. TAKES_NIGHTS is the same predicate the
       booking endpoint uses before it accepts a stay, so the calendar never
       offers a night the server would refuse — including the short hold an
       unpaid booking keeps while the guest is in Paystack's checkout. */
    const bookingRows = await sql`
      SELECT apartment_id, check_in, check_out FROM bookings
      WHERE apartment_id = ANY(${ids})
        AND (${sql.unsafe(TAKES_NIGHTS)})
    `;
    for (const row of bookingRows) {
      const target = blocked.get(row.apartment_id);
      if (!target) continue;
      const ci = String(row.check_in).slice(0, 10);
      const co = String(row.check_out).slice(0, 10);
      expandRange(ci, co).forEach(d => target.add(d));
    }

    const byApartment = {};
    const unknown = [];
    for (const id of ids) {
      const set = blocked.get(id);
      /* An id that matched no row is not "fully available" — say so, so the
         client never disables a calendar from a typo. */
      if (!aptRows.some(row => row.id === id)) { unknown.push(id); continue; }
      byApartment[id] = [...set].sort();
    }

    /* Same "today" the server uses when it validates a booking. */
    const today = lagosToday();

    /* Single apartment: the original shape, unchanged for older callers. */
    if (single) {
      return json({
        ok: true,
        apartmentId: single,
        today,
        unavailableDates: byApartment[single] || [],
        ...(unknown.length ? { unknown } : {}),
      });
    }

    return json({ ok: true, today, apartments: byApartment, ...(unknown.length ? { unknown } : {}) });
  } catch (err) {
    console.error(err);
    return badRequest("Could not check availability.", 500);
  }
};
