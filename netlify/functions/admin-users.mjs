import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireAdmin } from "./_lib/auth.mjs";

export default async (req) => {
  const admin = await requireAdmin(req);
  if (admin.error) return admin.error;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);
  const sql = neon(dbUrl);

  try {
    await ensureUserProfilesTable(sql);

    if (req.method === "GET") {
      const rows = await sql`
        SELECT user_id, email, full_name, phone, country, role, created_at, updated_at
        FROM user_profiles
        ORDER BY created_at DESC
        LIMIT 200
      `;
      return json({ ok: true, users: rows });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || !body.email) return badRequest("Email is required.");
      const email = String(body.email).trim().toLowerCase();
      const role = body.role === "admin" ? "admin" : "guest";
      const userId = body.userId || crypto.randomUUID();

      const rows = await sql`
        INSERT INTO user_profiles (user_id, email, full_name, phone, country, role)
        VALUES (${userId}, ${email}, ${body.fullName || ""}, ${body.phone || ""}, ${body.country || "Nigeria"}, ${role})
        ON CONFLICT (email) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          phone = EXCLUDED.phone,
          country = EXCLUDED.country,
          role = EXCLUDED.role,
          updated_at = NOW()
        RETURNING user_id, email, full_name, phone, country, role, created_at, updated_at
      `;
      return json({ ok: true, user: rows[0] }, 201);
    }

    if (req.method === "PATCH") {
      const body = await req.json().catch(() => null);
      if (!body || !body.userId) return badRequest("userId is required.");
      const role = body.role === "admin" ? "admin" : body.role === "guest" ? "guest" : null;

      const rows = await sql`
        UPDATE user_profiles
        SET
          full_name = COALESCE(${body.fullName ?? null}, full_name),
          phone = COALESCE(${body.phone ?? null}, phone),
          country = COALESCE(${body.country ?? null}, country),
          role = COALESCE(${role}, role),
          updated_at = NOW()
        WHERE user_id = ${body.userId}
        RETURNING user_id, email, full_name, phone, country, role, created_at, updated_at
      `;
      if (!rows.length) return badRequest("User not found.", 404);
      return json({ ok: true, user: rows[0] });
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const userId = url.searchParams.get("userId");
      if (!userId) return badRequest("Provide ?userId=... to delete a user.");
      if (userId === admin.profile.user_id) {
        return badRequest("You cannot delete your own admin account.", 400);
      }
      const rows = await sql`DELETE FROM user_profiles WHERE user_id = ${userId} RETURNING user_id`;
      if (!rows.length) return badRequest("User not found.", 404);
      return json({ ok: true, deleted: rows[0].user_id });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    return badRequest(err.message || "Database error.", 500);
  }
};
