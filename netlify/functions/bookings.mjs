import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";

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
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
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

      const { apartmentId, guestName, guestEmail, guestPhone, checkIn, checkOut, guests, totalAmount, notes } = body;
      if (!apartmentId || !guestName || !guestEmail || !checkIn || !checkOut) {
        return badRequest("Missing required booking fields.");
      }

      const id = crypto.randomUUID();
      const reference = body.reference || makeReference();

      const rows = await sql`
        INSERT INTO bookings (id, reference, apartment_id, guest_name, guest_email, guest_phone, check_in, check_out, guests, total_amount, notes)
        VALUES (${id}, ${reference}, ${apartmentId}, ${guestName}, ${guestEmail}, ${guestPhone || null}, ${checkIn}, ${checkOut}, ${Number(guests || 1)}, ${totalAmount != null ? Number(totalAmount) : null}, ${notes || null})
        RETURNING *
      `;
      return json({ ok: true, booking: rows[0] }, 201);
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    return badRequest(err.message || "Database error.", 500);
  }
};
