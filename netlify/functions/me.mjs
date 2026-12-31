import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireUser } from "./_lib/auth.mjs";
import { countryByName, parsePhoneNumber } from "./_lib/validate.mjs";

function shape(profile) {
  return {
    id: profile.user_id,
    email: profile.email,
    name: profile.full_name || "",
    phone: profile.phone || "",
    country: profile.country || "Nigeria",
    notificationPreference: profile.notification_preference || "whatsapp",
    phoneVerified: Boolean(profile.phone_verified_at),
    emailVerified: Boolean(profile.email_verified_at),
    role: profile.role,
  };
}

export { shape as shapeProfile };

export default async (req) => {
  if (req.method !== "GET" && req.method !== "PATCH") return badRequest("Method not allowed.", 405);

  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  if (req.method === "GET") return json({ ok: true, user: shape(auth.profile) });

  /* PATCH: a guest editing their own profile. Only their own row is touched,
     and the email stays owned by the auth provider. Phone numbers arrive in
     any shape the form allows (local with trunk 0, or full international)
     and are stored E.164 via the shared parser; changing the number clears
     its OTP verification. Government ID is deliberately NOT part of the
     profile: a guest shows one ID per booking, recorded on the booking
     row only (see bookings.mjs). Phone numbers are unique across accounts
     (they double as a sign-in/recovery identifier). `phoneLinked` is set
     only after Neon confirmed the number at booking step 3 and marks the
     profile phone verified. */
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");

  const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);
  const name = clean(body.name, 120);
  const country = clean(body.country, 80);
  const preferenceRaw = clean(body.notificationPreference, 20);

  let phone;
  if (body.phone !== undefined) {
    const rawPhone = clean(body.phone, 40) || "";
    if (!rawPhone) {
      phone = "";
    } else {
      const countryEntry = countryByName(country || auth.profile.country || "Nigeria");
      const parsed = parsePhoneNumber(rawPhone, {
        ...(countryEntry ? { iso: countryEntry[1] } : {}),
        ...(clean(body.phoneDialCode, 10) ? { dialCode: clean(body.phoneDialCode, 10) } : {}),
      });
      if (!parsed.valid) return badRequest(parsed.error);
      phone = parsed.e164;
    }
  }

  let notificationPreference;
  if (preferenceRaw !== undefined) {
    if (!["whatsapp", "email"].includes(preferenceRaw)) {
      return badRequest("Choose how we send booking updates: WhatsApp or email.");
    }
    notificationPreference = preferenceRaw;
  }

  if (name !== undefined && name.length < 2) return badRequest("Enter your full name.");
  if (name === undefined && phone === undefined && country === undefined
    && notificationPreference === undefined) {
    return badRequest("Nothing to update.");
  }

  const phoneChanged = phone !== undefined && phone !== (auth.profile.phone || "");

  const sql = neon(dbUrl);
  try {
    await ensureUserProfilesTable(sql);
    if (phone) {
      const dup = await sql`
        SELECT user_id FROM user_profiles
        WHERE phone = ${phone} AND user_id <> ${auth.profile.user_id}
        LIMIT 1
      `;
      if (dup.length) {
        return badRequest("That WhatsApp number is already on another account. Use a different number, or log in to that account.", 409);
      }
    }
    const rows = await sql`
      UPDATE user_profiles
      SET full_name = ${name !== undefined ? name : (auth.profile.full_name || "")},
          phone = ${phone !== undefined ? phone : (auth.profile.phone || "")},
          country = ${country !== undefined ? country : (auth.profile.country || "Nigeria")},
          notification_preference = ${notificationPreference !== undefined ? notificationPreference : (auth.profile.notification_preference || "whatsapp")},
          phone_verified_at = CASE WHEN ${phoneChanged} THEN NULL WHEN ${body.phoneLinked === true} THEN NOW() ELSE phone_verified_at END,
          updated_at = NOW()
      WHERE user_id = ${auth.profile.user_id}
      RETURNING *
    `;
    if (!rows.length) return badRequest("Your profile could not be updated.", 500);
    return json({ ok: true, user: shape(rows[0]) });
  } catch (err) {
    console.error(err);
    return badRequest("Could not save your profile.", 500);
  }
};
