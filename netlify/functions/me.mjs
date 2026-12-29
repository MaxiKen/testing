import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireUser } from "./_lib/auth.mjs";
import { GOV_ID_KEYS, countryByName, normalizeGovId, parsePhoneNumber, validateGovId } from "./_lib/validate.mjs";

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
    idType: profile.id_type || "",
    /* The guest's own ID number, for their own edit form only. */
    idNumber: profile.id_number || "",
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
     its OTP verification. ID is one document only: NIN, voter's card, or
     passport — format-checked here and in the browser. */
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");

  const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);
  const name = clean(body.name, 120);
  const country = clean(body.country, 80);
  const preferenceRaw = clean(body.notificationPreference, 20);
  const idTypeRaw = clean(body.idType, 30);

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

  let idType = auth.profile.id_type || null;
  let idNumber = auth.profile.id_number || null;
  if (idTypeRaw !== undefined || body.idNumber !== undefined) {
    const nextType = idTypeRaw || idType || "";
    const nextNumber = clean(body.idNumber, 40) || "";
    if (nextNumber) {
      if (!GOV_ID_KEYS.includes(nextType)) {
        return badRequest("Choose one ID type: NIN, voter's card, or passport.");
      }
      const checked = validateGovId(nextType, nextNumber);
      if (!checked.valid) return badRequest(checked.error);
      idType = nextType;
      idNumber = checked.normalized;
    }
  }

  if (name !== undefined && name.length < 2) return badRequest("Enter your full name.");
  if (name === undefined && phone === undefined && country === undefined
    && notificationPreference === undefined && idTypeRaw === undefined && body.idNumber === undefined) {
    return badRequest("Nothing to update.");
  }

  const phoneChanged = phone !== undefined && phone !== (auth.profile.phone || "");

  const sql = neon(dbUrl);
  try {
    await ensureUserProfilesTable(sql);
    const rows = await sql`
      UPDATE user_profiles
      SET full_name = ${name !== undefined ? name : (auth.profile.full_name || "")},
          phone = ${phone !== undefined ? phone : (auth.profile.phone || "")},
          country = ${country !== undefined ? country : (auth.profile.country || "Nigeria")},
          notification_preference = ${notificationPreference !== undefined ? notificationPreference : (auth.profile.notification_preference || "whatsapp")},
          phone_verified_at = ${phoneChanged ? null : auth.profile.phone_verified_at || null},
          id_type = ${idType},
          id_number = ${idNumber},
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
