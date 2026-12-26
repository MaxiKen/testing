import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";

function expandRange(startStr, endStr) {
  const dates = [];
  const start = new Date(`${startStr}T00:00:00Z`);
  const end = new Date(`${endStr}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return dates;
  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
    if (dates.length > 366) break;
  }
  return dates;
}

export default async (req) => {
  if (req.method !== "GET") return badRequest("Method not allowed.", 405);

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);

  const url = new URL(req.url);
  const apartmentId = url.searchParams.get("apartmentId");
  if (!apartmentId) return badRequest("Provide ?apartmentId=... to check availability.");

  const sql = neon(dbUrl);
  try {
    const blocked = new Set();

    // 1. Offline blocked dates managed by admin on the apartment
    const aptRows = await sql`SELECT data FROM apartments WHERE id = ${apartmentId} LIMIT 1`;
    if (aptRows.length) {
      const list = aptRows[0].data?.blockedDates;
      if (Array.isArray(list)) {
        list.forEach(item => {
          const s = String(item || "").trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(s)) blocked.add(s);
          else if (/^\d{4}-\d{2}-\d{2}\s*:\s*\d{4}-\d{2}-\d{2}$/.test(s)) {
            const [a, b] = s.split(":").map(x => x.trim());
            expandRange(a, b).forEach(d => blocked.add(d));
          }
        });
      }
    }

    // 2. Confirmed / checked-in bookings in Postgres
    const bRows = await sql`
      SELECT check_in, check_out FROM bookings
      WHERE apartment_id = ${apartmentId}
        AND (
          status IN ('confirmed', 'checked_in')
          OR (status = 'pending' AND hold_expires_at IS NOT NULL AND hold_expires_at > NOW())
        )
    `;
    bRows.forEach(r => {
      const ci = String(r.check_in).slice(0, 10);
      const co = String(r.check_out).slice(0, 10);
      expandRange(ci, co).forEach(d => blocked.add(d));
    });

    return json({
      ok: true,
      apartmentId,
      unavailableDates: [...blocked].sort(),
    });
  } catch (err) {
    return badRequest(err.message || "Could not check availability.", 500);
  }
};
