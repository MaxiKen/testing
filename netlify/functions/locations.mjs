import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";
import { ensureOnce } from "./_lib/db.mjs";

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT,
      description TEXT,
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
    await ensureOnce("locations", () => ensureTable(sql));

    if (req.method === "GET") {
      const rows = await sql`SELECT * FROM locations ORDER BY name ASC`;
      return json({ ok: true, locations: rows });
    }

    const admin = await requireAdmin(req);
    if (admin.error) return admin.error;

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || !body.name) return badRequest("Location name is required.");
      const id = body.id || crypto.randomUUID();
      const rows = await sql`
        INSERT INTO locations (id, name, city, description)
        VALUES (${id}, ${String(body.name).trim()}, ${body.city || "Abuja"}, ${body.description || ""})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          city = EXCLUDED.city,
          description = EXCLUDED.description,
          updated_at = NOW()
        RETURNING *
      `;
      return json({ ok: true, location: rows[0] }, 201);
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (!id) return badRequest("Provide ?id=... to delete a location.");
      const rows = await sql`DELETE FROM locations WHERE id = ${id} RETURNING id`;
      if (!rows.length) return badRequest("Location not found.", 404);
      return json({ ok: true, deleted: rows[0].id });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    console.error(err);
    return badRequest("Database error.", 500);
  }
};
