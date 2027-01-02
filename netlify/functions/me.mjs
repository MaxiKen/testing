import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireUser } from "./_lib/auth.mjs";
import { countryByName, isEmail, parsePhoneNumber } from "./_lib/validate.mjs";
import { isChannel } from "./_lib/notifications.mjs";

/* The signed-in guest's own record.
 *
 * The phone number is the identity — it is what they sign in with and where
 * codes go — and the email is now optional: it is a receipts address, nothing
 * more. That is the reverse of how this used to work, and it is why `email`
 * may legitimately come back as "".
 */
function shape(profile) {
  return {
    id: profile.user_id,
    phone: profile.phone || "",
    name: profile.full_name || "",
    email: profile.email || "",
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

  /* PATCH: a guest editing their own profile. Only their own row is touched.
     Phone numbers arrive in any shape the form allows (local with trunk 0, or
     full international) and are stored E.164 via the shared parser; changing the
     number clears its verification and its password, because the number IS the
     login — the guest then claims the new number with a WhatsApp code.
     Government ID is deliberately NOT part of the profile: a guest shows one ID
     per booking, recorded on the booking row only (see bookings.mjs). */
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");

  const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);
  const name = clean(body.name, 120);
  const country = clean(body.country, 80);
  const preferenceRaw = clean(body.notificationPreference, 20);
  const emailRaw = clean(body.email, 200);

  let phone;
  if (body.phone !== undefined) {
    const rawPhone = clean(body.phone, 40) || "";
    if (!rawPhone) {
      /* A guest cannot empty the number they sign in with. */
      return badRequest("Your phone number is how you sign in — it cannot be removed. Change it to another number instead.");
    }
    const countryEntry = countryByName(country || auth.profile.country || "Nigeria");
    const parsed = parsePhoneNumber(rawPhone, {
      ...(countryEntry ? { iso: countryEntry[1] } : {}),
      ...(clean(body.phoneDialCode, 10) ? { dialCode: clean(body.phoneDialCode, 10) } : {}),
    });
    if (!parsed.valid) return badRequest(parsed.error);
    phone = parsed.e164;
  }

  let email;
  if (emailRaw !== undefined) {
    if (!emailRaw) {
      email = ""; /* clearing it is allowed: it is only a receipts address */
    } else {
      if (!isEmail(emailRaw)) return badRequest("Enter a valid email address, or leave it empty.");
      email = emailRaw.toLowerCase();
    }
  }

  let notificationPreference;
  if (preferenceRaw !== undefined) {
    if (!isChannel(preferenceRaw)) {
      return badRequest("Choose how we reach you: WhatsApp, SMS or email.");
    }
    if (preferenceRaw === "email" && !email && !auth.profile.email) {
      return badRequest("Add an email address first, then choose email for booking updates.");
    }
    notificationPreference = preferenceRaw;
  }

  if (name !== undefined && name.length < 2) return badRequest("Enter your full name.");
  if (name === undefined && phone === undefined && email === undefined
    && country === undefined && notificationPreference === undefined) {
    return badRequest("Nothing to update.");
  }

  const phoneChanged = phone !== undefined && phone !== (auth.profile.phone || "");
  const emailChanged = email !== undefined && email !== (auth.profile.email || "");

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
        return badRequest("That phone number is already on another account. Use a different number, or log in to that account.", 409);
      }
    }
    if (email) {
      const dupEmail = await sql`
        SELECT user_id FROM user_profiles
        WHERE LOWER(email) = ${email} AND user_id <> ${auth.profile.user_id}
        LIMIT 1
      `;
      if (dupEmail.length) {
        return badRequest("That email is already on another account.", 409);
      }
    }

    const rows = await sql`
      UPDATE user_profiles
      SET full_name = ${name !== undefined ? name : (auth.profile.full_name || "")},
          phone = ${phone !== undefined ? phone : (auth.profile.phone || "")},
          email = ${email !== undefined ? (email || null) : (auth.profile.email || null)},
          country = ${country !== undefined ? country : (auth.profile.country || "Nigeria")},
          notification_preference = ${notificationPreference !== undefined ? notificationPreference : (auth.profile.notification_preference || "whatsapp")},
          phone_verified_at = CASE
            WHEN ${phoneChanged} THEN NULL
            WHEN ${body.phoneLinked === true} THEN NOW()
            ELSE phone_verified_at END,
          password_hash = CASE WHEN ${phoneChanged} THEN NULL ELSE password_hash END,
          email_verified_at = CASE WHEN ${emailChanged} THEN NULL ELSE email_verified_at END,
          updated_at = NOW()
      WHERE user_id = ${auth.profile.user_id}
      RETURNING *
    `;
    if (!rows.length) return badRequest("Your profile could not be updated.", 500);
    /* Changing the number signs them out of nothing, but it does clear the
       password: the next sign-in claims the new number with a code. Say so in
       the response so the page can explain it. */
    return json({ ok: true, user: shape(rows[0]), needsPhoneClaim: phoneChanged });
  } catch (err) {
    console.error(err);
    return badRequest("Could not save your profile.", 500);
  }
};
