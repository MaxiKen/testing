import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireUser } from "./_lib/auth.mjs";

function shape(profile) {
  return {
    id: profile.user_id,
    email: profile.email,
    name: profile.full_name || "",
    phone: profile.phone || "",
    country: profile.country || "Nigeria",
    role: profile.role,
  };
}

export default async (req) => {
  if (req.method !== "GET" && req.method !== "PATCH") return badRequest("Method not allowed.", 405);

  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  if (req.method === "GET") return json({ ok: true, user: shape(auth.profile) });

  /* PATCH: a guest editing their own profile. Only their own row is touched,
     and the email stays owned by the auth provider. */
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");

  const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);
  const name = clean(body.name, 120);
  const phone = clean(body.phone, 40);
  const country = clean(body.country, 80);

  if (name !== undefined && name.length < 2) return badRequest("Enter your full name.");
  if (phone !== undefined && phone && !/^[0-9+()\s-]{7,}$/.test(phone)) {
    return badRequest("Enter a valid phone number.");
  }
  if (name === undefined && phone === undefined && country === undefined) {
    return badRequest("Nothing to update.");
  }

  const sql = neon(dbUrl);
  try {
    await ensureUserProfilesTable(sql);
    const rows = await sql`
      UPDATE user_profiles
      SET full_name = ${name !== undefined ? name : (auth.profile.full_name || "")},
          phone = ${phone !== undefined ? phone : (auth.profile.phone || "")},
          country = ${country !== undefined ? country : (auth.profile.country || "Nigeria")},
          updated_at = NOW()
      WHERE user_id = ${auth.profile.user_id}
      RETURNING user_id, email, full_name, phone, country, role
    `;
    if (!rows.length) return badRequest("Your profile could not be updated.", 500);
    return json({ ok: true, user: shape(rows[0]) });
  } catch (err) {
    console.error(err);
    return badRequest("Could not save your profile.", 500);
  }
};
