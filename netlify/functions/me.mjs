import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireUser } from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "GET" && req.method !== "PATCH" && req.method !== "PUT") {
    return badRequest("Method not allowed.", 405);
  }

  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  /* Guests updating their own name / phone / country. Role is never writable here. */
  if (req.method === "PATCH" || req.method === "PUT") {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");
    const dbUrl = getDatabaseUrl();
    const clean = (v, max = 120) => (v == null ? null : String(v).trim().slice(0, max));

    if (dbUrl) {
      const fullName = clean(body.fullName);
      const phone = clean(body.phone, 40);
      const country = clean(body.country, 80);
      const sql = neon(dbUrl);
      try {
        await sql`
          UPDATE user_profiles
          SET full_name = COALESCE(${fullName}, full_name),
              phone = COALESCE(${phone}, phone),
              country = COALESCE(${country}, country),
              updated_at = NOW()
          WHERE user_id = ${auth.profile.user_id}
        `;
      } catch {
        return badRequest("Could not save your profile right now.", 500);
      }
    }

    return json({
      ok: true,
      user: {
        id: auth.profile.user_id,
        email: auth.profile.email,
        name: body.fullName != null ? clean(body.fullName) : (auth.profile.full_name || auth.user.name || ""),
        phone: body.phone != null ? clean(body.phone, 40) : (auth.profile.phone || ""),
        country: body.country != null ? clean(body.country, 80) : (auth.profile.country || "Nigeria"),
        role: auth.profile.role,
      },
    });
  }

  return json({
    ok: true,
    user: {
      id: auth.profile.user_id,
      email: auth.profile.email,
      name: auth.profile.full_name || auth.user.name || "",
      phone: auth.profile.phone || "",
      country: auth.profile.country || "Nigeria",
      role: auth.profile.role,
    },
  });
};
