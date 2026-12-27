import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import { ensureOnce } from "./_lib/db.mjs";
import { LIMITS, isName } from "./_lib/validate.mjs";

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      apartment_id TEXT,
      author_name TEXT NOT NULL,
      rating INT NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      verified BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export default async (req) => {
  const limited = rateLimit(req, { name: "reviews", limit: 5, windowMs: 60 * 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);
  const sql = neon(dbUrl);

  try {
    await ensureOnce("reviews", () => ensureTable(sql));

    if (req.method === "GET") {
      const url = new URL(req.url);
      const apartmentId = url.searchParams.get("apartmentId");
      const rows = apartmentId
        ? await sql`SELECT * FROM reviews WHERE apartment_id = ${apartmentId} ORDER BY created_at DESC`
        : await sql`SELECT * FROM reviews ORDER BY created_at DESC LIMIT 200`;
      return json({ ok: true, reviews: rows });
    }

    const admin = await requireAdmin(req);
    if (admin.error) return admin.error;

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || !body.authorName || !body.comment) {
        return badRequest("Author name and comment are required.");
      }
      if (!isName(body.authorName)) {
        return badRequest(`A reviewer name must be between ${LIMITS.nameMin} and ${LIMITS.nameMax} characters.`);
      }
      if (String(body.comment).trim().length > LIMITS.reviewMax) {
        return badRequest(`Please keep a review under ${LIMITS.reviewMax} characters.`);
      }
      const id = body.id || crypto.randomUUID();
      const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
      const rows = await sql`
        INSERT INTO reviews (id, apartment_id, author_name, rating, comment, verified)
        VALUES (${id}, ${body.apartmentId || null}, ${String(body.authorName).trim()}, ${rating}, ${String(body.comment).trim()}, ${body.verified !== false})
        RETURNING *
      `;
      return json({ ok: true, review: rows[0] }, 201);
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (!id) return badRequest("Provide ?id=... to delete a review.");
      const rows = await sql`DELETE FROM reviews WHERE id = ${id} RETURNING id`;
      if (!rows.length) return badRequest("Review not found.", 404);
      return json({ ok: true, deleted: rows[0].id });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    console.error(err);
    return badRequest("Database error.", 500);
  }
};
