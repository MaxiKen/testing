import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS apartments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      location TEXT,
      price_per_night NUMERIC,
      bedrooms INT,
      bathrooms INT,
      max_guests INT,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export default async (req) => {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);

  const sql = neon(dbUrl);
  try {
    await ensureTable(sql);

    if (req.method === "GET") {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (id) {
        const rows = await sql`SELECT id, title, location, price_per_night, bedrooms, bathrooms, max_guests, data, created_at, updated_at FROM apartments WHERE id = ${id} LIMIT 1`;
        if (!rows.length) return badRequest("Apartment not found.", 404);
        return json({ ok: true, apartment: rows[0] });
      }
      const rows = await sql`SELECT id, title, location, price_per_night, bedrooms, bathrooms, max_guests, data, created_at, updated_at FROM apartments ORDER BY created_at DESC`;
      /* The public list is the first thing every page asks for, and a cold
         database makes that the slowest request on the site. Let Netlify's CDN
         answer it for 20s and serve a slightly stale copy while it refreshes;
         browsers still always revalidate with us. Only successful reads are
         cached, so a failure is never stored. */
      return json({ ok: true, apartments: rows }, 200, {
        "netlify-cdn-cache-control": "public, max-age=20, stale-while-revalidate=60",
      });
    }

    // All write methods require Admin role
    const admin = await requireAdmin(req);
    if (admin.error) return admin.error;

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || !body.title) return badRequest("Apartment title is required.");

      const id = body.id || crypto.randomUUID();
      const rows = await sql`
        INSERT INTO apartments (id, title, location, price_per_night, bedrooms, bathrooms, max_guests, data)
        VALUES (
          ${id},
          ${String(body.title).trim()},
          ${body.location || null},
          ${body.pricePerNight != null && body.pricePerNight !== "" ? Number(body.pricePerNight) : null},
          ${body.bedrooms != null && body.bedrooms !== "" ? Number(body.bedrooms) : null},
          ${body.bathrooms != null && body.bathrooms !== "" ? Number(body.bathrooms) : null},
          ${body.maxGuests != null && body.maxGuests !== "" ? Number(body.maxGuests) : null},
          ${JSON.stringify(body.data || {})}::jsonb
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          location = EXCLUDED.location,
          price_per_night = EXCLUDED.price_per_night,
          bedrooms = EXCLUDED.bedrooms,
          bathrooms = EXCLUDED.bathrooms,
          max_guests = EXCLUDED.max_guests,
          data = EXCLUDED.data,
          updated_at = NOW()
        RETURNING *
      `;
      return json({ ok: true, apartment: rows[0] }, 201);
    }

    if (req.method === "PUT" || req.method === "PATCH") {
      const body = await req.json().catch(() => null);
      if (!body || !body.id) return badRequest("Apartment id is required.");

      const rows = await sql`
        UPDATE apartments
        SET
          title = COALESCE(${body.title != null ? String(body.title).trim() : null}, title),
          location = COALESCE(${body.location ?? null}, location),
          price_per_night = COALESCE(${body.pricePerNight != null && body.pricePerNight !== "" ? Number(body.pricePerNight) : null}, price_per_night),
          bedrooms = COALESCE(${body.bedrooms != null && body.bedrooms !== "" ? Number(body.bedrooms) : null}, bedrooms),
          bathrooms = COALESCE(${body.bathrooms != null && body.bathrooms !== "" ? Number(body.bathrooms) : null}, bathrooms),
          max_guests = COALESCE(${body.maxGuests != null && body.maxGuests !== "" ? Number(body.maxGuests) : null}, max_guests),
          data = COALESCE(${body.data ? JSON.stringify(body.data) : null}::jsonb, data),
          updated_at = NOW()
        WHERE id = ${body.id}
        RETURNING *
      `;
      if (!rows.length) return badRequest("Apartment not found.", 404);
      return json({ ok: true, apartment: rows[0] });
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (!id) return badRequest("Provide ?id=... to delete an apartment.");
      const rows = await sql`DELETE FROM apartments WHERE id = ${id} RETURNING id`;
      if (!rows.length) return badRequest("Apartment not found.", 404);
      return json({ ok: true, deleted: rows[0].id });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    console.error(err);
    return badRequest("Database error.", 500);
  }
};
