import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";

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
      return json({ ok: true, apartments: rows });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    return badRequest(err.message || "Database error.", 500);
  }
};
