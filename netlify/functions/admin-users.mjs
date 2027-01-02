import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getAuthConfig, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireAdmin } from "./_lib/auth.mjs";

export default async (req) => {
  const admin = await requireAdmin(req);
  if (admin.error) return admin.error;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);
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
      const fullName = String(body.fullName || "").trim() || email.split("@")[0];
      const role = body.role === "admin" ? "admin" : "guest";
      let userId = body.userId || crypto.randomUUID();

      // If password is supplied, create the real Neon Auth login account too
      if (body.password) {
        if (String(body.password).length < 8) {
          return badRequest("Password must be at least 8 characters.");
        }
        const { baseUrl } = getAuthConfig();
        if (!baseUrl) return badRequest("Sign-in isn't available right now. Please try again later.", 500);

        const url = new URL(req.url);
        const origin = req.headers.get("origin") || url.origin;
        const authRes = await fetch(`${baseUrl}/sign-up/email`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
          },
          body: JSON.stringify({
            name: fullName,
            email,
            password: String(body.password),
          }),
        });
        const authData = await authRes.json().catch(() => ({}));
        if (!authRes.ok) {
          return badRequest(authData.message || authData.error || `Could not create auth account (${authRes.status}).`, authRes.status);
        }
        if (authData.user?.id) userId = authData.user.id;
      }

      const rows = await sql`
        INSERT INTO user_profiles (user_id, email, full_name, phone, country, role)
        VALUES (${userId}, ${email}, ${fullName}, ${body.phone || null}, ${body.country || "Nigeria"}, ${role})
        ON CONFLICT (email) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          phone = EXCLUDED.phone,
          country = EXCLUDED.country,
          role = EXCLUDED.role,
          updated_at = NOW()
        RETURNING user_id, email, full_name, phone, country, role, created_at, updated_at
      `;
      return json({ ok: true, user: rows[0], authCreated: Boolean(body.password) }, 201);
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
    console.error(err);
    return badRequest("Something went wrong. Please try again.", 500);
  }
};
