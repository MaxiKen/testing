import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";
import { ensureOnce } from "./_lib/db.mjs";

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS site_settings (
      id TEXT PRIMARY KEY,
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export default async (req) => {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);
  const sql = neon(dbUrl);

  try {
    await ensureOnce("site_settings", () => ensureTable(sql));

    if (req.method === "GET") {
      const rows = await sql`SELECT settings, updated_at FROM site_settings WHERE id = 'default' LIMIT 1`;
      return json({
        ok: true,
        settings: rows[0]?.settings || {},
        updatedAt: rows[0]?.updated_at || null,
      });
    }

    const admin = await requireAdmin(req);
    if (admin.error) return admin.error;

    if (req.method === "PUT" || req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");

      const rows = await sql`
        INSERT INTO site_settings (id, settings, updated_at)
        VALUES ('default', ${JSON.stringify(body)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET
          settings = EXCLUDED.settings,
          updated_at = NOW()
        RETURNING settings, updated_at
      `;
      return json({ ok: true, settings: rows[0].settings, updatedAt: rows[0].updated_at });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    console.error(err);
    return badRequest("Database error.", 500);
  }
};
