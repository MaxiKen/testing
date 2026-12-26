import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";

const ALLOWED_STATUSES = new Set(["pending", "confirmed", "checked_in", "completed", "cancelled"]);

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      reference TEXT UNIQUE NOT NULL,
      apartment_id TEXT NOT NULL,
      guest_name TEXT NOT NULL,
      guest_email TEXT NOT NULL,
      guest_phone TEXT,
      check_in DATE NOT NULL,
      check_out DATE NOT NULL,
      guests INT NOT NULL DEFAULT 1,
      total_amount NUMERIC,
      status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT,
      paystack_ref TEXT,
      paid_at TIMESTAMPTZ,
      hold_expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  // Existing databases: add the payment timestamp columns in place.
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paystack_ref TEXT`;
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`;
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS hold_expires_at TIMESTAMPTZ`;
}

function makeReference() {
  return "MSP-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

export default async (req) => {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);

  const sql = neon(dbUrl);
  try {
    await ensureTable(sql);

    if (req.method === "GET") {
      const url = new URL(req.url);
      if (url.searchParams.get("all") === "1") {
        const admin = await requireAdmin(req);
        if (admin.error) return admin.error;
        const rows = await sql`SELECT * FROM bookings ORDER BY created_at DESC LIMIT 200`;
        return json({ ok: true, bookings: rows });
      }

      const reference = url.searchParams.get("reference");
      const email = url.searchParams.get("email");
      if (!reference && !email) {
        return badRequest("Provide ?reference=... or ?email=... to look up bookings.");
      }
      const rows = reference
        ? await sql`SELECT * FROM bookings WHERE UPPER(reference) = UPPER(${reference}) ORDER BY created_at DESC`
        : await sql`SELECT * FROM bookings WHERE LOWER(guest_email) = LOWER(${email}) ORDER BY created_at DESC`;
      return json({ ok: true, bookings: rows });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body) return badRequest("Invalid JSON body.");

      /* Guests cancel with the reference + the email they booked with. */
      if (body.action === "cancel") {
        const reference = String(body.reference || "").trim();
        const email = String(body.email || "").trim();
        if (!reference || !email) return badRequest("Provide the booking reference and email to cancel.");
        const found = await sql`
          SELECT id, status, check_in FROM bookings
          WHERE UPPER(reference) = UPPER(${reference}) AND LOWER(guest_email) = LOWER(${email})
          LIMIT 1
        `;
        if (!found.length) return badRequest("No booking matches that reference and email.", 404);
        const booking = found[0];
        if (["cancelled", "completed", "checked_in"].includes(booking.status)) {
          return badRequest("This booking can no longer be cancelled online. Please contact us on WhatsApp.", 409);
        }
        const todayIso = new Date().toISOString().slice(0, 10);
        if (String(booking.check_in || "").slice(0, 10) <= todayIso) {
          return badRequest("This stay has already started — please contact us to cancel.", 409);
        }
        const cancelled = await sql`
          UPDATE bookings SET status = 'cancelled', hold_expires_at = NULL
          WHERE id = ${booking.id} RETURNING *
        `;
        return json({ ok: true, booking: cancelled[0] });
      }

      const { apartmentId, guestName, guestEmail, guestPhone, checkIn, checkOut, guests, totalAmount, notes } = body;
      if (!apartmentId || !guestName || !guestEmail || !checkIn || !checkOut) {
        return badRequest("Missing required booking fields.");
      }

      const isIsoDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
      if (!isIsoDate(checkIn) || !isIsoDate(checkOut)) {
        return badRequest("Dates must be in YYYY-MM-DD format.");
      }
      if (checkOut <= checkIn) {
        return badRequest("Check-out must be after check-in.");
      }
      const today = new Date().toISOString().slice(0, 10);
      if (checkIn < today) {
        return badRequest("Check-in cannot be in the past.");
      }
      const nights = Math.round((Date.parse(checkOut + "T00:00:00Z") - Date.parse(checkIn + "T00:00:00Z")) / 86400000);
      if (!Number.isFinite(nights) || nights < 1 || nights > 365) {
        return badRequest("That stay length is not supported.");
      }

      // The price must be computed here: the browser value can be tampered with.
      let serverTotal = totalAmount != null && totalAmount !== "" ? Number(totalAmount) : null;
      try {
        const aptRows = await sql`SELECT price_per_night, data FROM apartments WHERE id = ${apartmentId} LIMIT 1`;
        if (aptRows.length) {
          const apt = aptRows[0];
          const extra = apt.data && typeof apt.data === "object" ? apt.data : {};
          const nightly = Number(apt.price_per_night || extra.pricePerNight || 0);
          if (Number.isFinite(nightly) && nightly > 0) {
            const subtotal = nightly * nights;
            const discount = Math.round(subtotal * (Number(extra.discountPercent || 0) / 100));
            const cleaning = Number(extra.cleaningFee || 0);
            serverTotal = subtotal - discount + cleaning;
          }

          // Offline dates the admin blocked must never be bookable online.
          const blocked = new Set();
          const expand = (raw) => {
            const str = String(raw || "").trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(str)) { blocked.add(str); return; }
            const m = str.match(/^(\d{4}-\d{2}-\d{2})\s*[:–-]\s*(\d{4}-\d{2}-\d{2})$/);
            if (!m) return;
            let d = new Date(m[1] + "T00:00:00Z");
            const end = new Date(m[2] + "T00:00:00Z");
            let guard = 0;
            while (d <= end && guard++ < 400) {
              blocked.add(d.toISOString().slice(0, 10));
              d.setUTCDate(d.getUTCDate() + 1);
            }
          };
          (Array.isArray(extra.blockedDates) ? extra.blockedDates : []).forEach(expand);
          if (blocked.size) {
            let cursor = new Date(checkIn + "T00:00:00Z");
            const end = new Date(checkOut + "T00:00:00Z");
            while (cursor < end) {
              const iso = cursor.toISOString().slice(0, 10);
              if (blocked.has(iso)) {
                return badRequest("Those dates are blocked for this apartment. Please pick different dates.", 409);
              }
              cursor.setUTCDate(cursor.getUTCDate() + 1);
            }
          }
        }
      } catch {}

      // Prevent double-booking: confirmed stays plus unpaid bookings still
      // holding their dates for the payment window.
      const overlap = await sql`
        SELECT reference, status, hold_expires_at FROM bookings
        WHERE apartment_id = ${apartmentId}
          AND (
            status IN ('confirmed', 'checked_in')
            OR (status = 'pending' AND hold_expires_at IS NOT NULL AND hold_expires_at > NOW())
          )
          AND check_in < ${checkOut}::date
          AND check_out > ${checkIn}::date
        LIMIT 1
      `;
      if (overlap.length) {
        const held = overlap[0].status === "pending";
        return badRequest(
          held
            ? "Someone is completing payment for those dates right now. Please try again in a few minutes or pick different dates."
            : "Sorry, this apartment is already booked for those dates. Please pick different dates.",
          409
        );
      }

      const id = crypto.randomUUID();
      const reference = body.reference || makeReference();

      const rows = await sql`
        INSERT INTO bookings (id, reference, apartment_id, guest_name, guest_email, guest_phone, check_in, check_out, guests, total_amount, notes, hold_expires_at)
        VALUES (${id}, ${reference}, ${apartmentId}, ${guestName}, ${guestEmail}, ${guestPhone || null}, ${checkIn}, ${checkOut}, ${Number(guests || 1)}, ${serverTotal != null && Number.isFinite(serverTotal) ? serverTotal : null}, ${notes || null}, NOW() + INTERVAL '30 minutes')
        RETURNING *
      `;
      return json({ ok: true, booking: rows[0] }, 201);
    }

    // Admin-only mutations
    const admin = await requireAdmin(req);
    if (admin.error) return admin.error;

    if (req.method === "PATCH") {
      const body = await req.json().catch(() => null);
      if (!body || !body.id || !body.status) {
        return badRequest("Provide id and status.");
      }
      if (!ALLOWED_STATUSES.has(body.status)) {
        return badRequest("Invalid booking status.");
      }
      const rows = await sql`
        UPDATE bookings SET status = ${body.status} WHERE id = ${body.id} RETURNING *
      `;
      if (!rows.length) return badRequest("Booking not found.", 404);
      return json({ ok: true, booking: rows[0] });
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (!id) return badRequest("Provide ?id=... to delete a booking.");
      const rows = await sql`DELETE FROM bookings WHERE id = ${id} RETURNING id`;
      if (!rows.length) return badRequest("Booking not found.", 404);
      return json({ ok: true, deleted: rows[0].id });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    return badRequest(err.message || "Database error.", 500);
  }
};
