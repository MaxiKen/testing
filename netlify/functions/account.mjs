/* The one account endpoint: sign in, create an account, or recover a password.
 *
 * A phone number is the identity. There is no email anywhere in this flow, and
 * no separate "register" request — the same call does both, which is what lets
 * the site have a single page instead of a login page and a registration page.
 *
 *   POST /api/account  { action: "check", phone }
 *        Is this number on WhatsApp? Sendchamp answers. Never says whether the
 *        number already has an account, so the page cannot be used to find out
 *        who signed up.
 *
 *   POST /api/account  { action: "signin", phone, password, name? }
 *        Signs in when the number has an account, creates one when it does not
 *        (then `name` is required). Answers 409 `needs_verification` for an
 *        account that predates this change: it has a phone number but no
 *        password yet, so it must be claimed with a WhatsApp code first.
 *
 *   POST /api/account  { action: "recover-request", phone }
 *        Sends a six-digit code to that number on WhatsApp. This is the ONLY
 *        recovery route — the email reset link is gone.
 *
 *   POST /api/account  { action: "recover-verify", phone, code, password }
 *        Checks the code, sets the new password and signs the guest in.
 *
 *   POST /api/account  { action: "change-password", currentPassword, password }
 *        Signed-in only. Proves the current password, then replaces it.
 *
 *   POST /api/account  { action: "signout" }
 *
 * Sessions are an HttpOnly cookie minted by _lib/accounts.mjs and stored in
 * account_sessions; see _lib/auth.mjs for how every other endpoint reads them.
 */

import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import {
  createSession,
  destroySession,
  ensureUserProfilesTable,
  isAdminPhone,
  pruneExpiredSessions,
  requireUser,
} from "./_lib/auth.mjs";
import {
  clearSessionCookie,
  hashPassword,
  passwordProblem,
  serializeSessionCookie,
  timingSafeTextEqual,
  verifyPassword,
} from "./_lib/accounts.mjs";
import { maskDestination, generateOtpCode, hashOtpCode, ensureOtpTable, sqlOtpStore, OTP_TTL_MINUTES, OTP_MAX_ATTEMPTS } from "./otp.mjs";
import { sendOtpMessage } from "./_lib/notifications.mjs";
import { checkWhatsAppNumber } from "./_lib/sendchamp.mjs";
import { parsePhoneNumber } from "./_lib/validate.mjs";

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
    role: profile.role || "guest",
  };
}

function withCookie(data, cookie, status = 200) {
  return json(data, status, { "set-cookie": cookie });
}

function readPhone(raw) {
  const parsed = parsePhoneNumber(String(raw ?? "").trim());
  if (!parsed.valid) return { error: parsed.error || "Enter a valid phone number." };
  return { e164: parsed.e164, countryName: parsed.countryName || "Nigeria", dialCode: parsed.dialCode };
}

function cleanName(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
}

export default async (req) => {
  if (String(req.method || "GET").toUpperCase() !== "POST") return badRequest("Method not allowed.", 405);

  /* Guessing a password, or hammering the WhatsApp check, are both limited per
     address. The window is long because a person needs a handful of tries. */
  const limited = rateLimit(req, { name: "account", limit: 20, windowMs: 10 * 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("Sign-in isn't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");
  const action = String(body.action || "").trim();

  const sql = neon(dbUrl);
  try {
    /* ---------- is this number on WhatsApp? ---------- */
    if (action === "check") {
      const phone = readPhone(body.phone);
      if (phone.error) return badRequest(phone.error);
      const result = await checkWhatsAppNumber(phone.e164);
      return json({
        ok: true,
        phone: phone.e164,
        country: phone.countryName,
        /* true / false / null — null means we could not ask, and the page must
           say nothing rather than claim the number is wrong. */
        onWhatsApp: result.onWhatsApp,
        checked: !result.skipped && result.ok,
      });
    }

    /* ---------- sign in, or create the account ---------- */
    if (action === "signin") {
      const phone = readPhone(body.phone);
      if (phone.error) return badRequest(phone.error);
      const password = String(body.password ?? "");
      const problem = passwordProblem(password);
      if (problem) return badRequest(problem);

      await ensureUserProfilesTable(sql);
      const rows = await sql`
        SELECT user_id, phone, email, full_name, country, notification_preference,
               phone_verified_at, email_verified_at, role, created_at, updated_at
        FROM user_profiles WHERE phone = ${phone.e164} LIMIT 1
      `;

      if (!rows.length) {
        /* New number: this is registration. A name is the only extra thing we
           ask for, and only here. */
        const name = cleanName(body.name);
        if (name.length < 2) {
          return json({
            ok: false,
            code: "name_required",
            error: "This number is new. Add your name to create your account.",
          }, 400);
        }
        const role = isAdminPhone(phone.e164) ? "admin" : "guest";
        const inserted = await sql`
          INSERT INTO user_profiles (user_id, phone, full_name, country, password_hash, role, updated_at)
          VALUES (${crypto.randomUUID()}, ${phone.e164}, ${name}, ${phone.countryName}, ${hashPassword(password)}, ${role}, NOW())
          RETURNING user_id, phone, email, full_name, country, notification_preference,
                    phone_verified_at, email_verified_at, role, created_at, updated_at
        `;
        const profile = inserted[0];
        const { token } = await createSession(sql, profile, req);
        return withCookie({ ok: true, created: true, user: shape(profile) }, serializeSessionCookie(token));
      }

      const profile = rows[0];

      /* An account made before phone-first sign-in has no password yet. It is
         claimed with a WhatsApp code, never by guessing — otherwise anyone who
         knew a guest's number could take the account over. */
      if (!profile.password_hash) {
        return json({
          ok: false,
          code: "needs_verification",
          error: "This number was added before phone sign-in. Send yourself a WhatsApp code to claim it.",
        }, 409);
      }

      if (!verifyPassword(password, profile.password_hash)) {
        return json({
          ok: false,
          code: "wrong_password",
          error: "That password doesn't match this number. Try again, or send yourself a WhatsApp code.",
        }, 401);
      }

      await pruneExpiredSessions(sql);
      const { token } = await createSession(sql, profile, req);
      return withCookie({ ok: true, created: false, user: shape(profile) }, serializeSessionCookie(token));
    }

    /* ---------- the only recovery route: a code on WhatsApp ---------- */
    if (action === "recover-request") {
      const phone = readPhone(body.phone);
      if (phone.error) return badRequest(phone.error);

      await ensureUserProfilesTable(sql);
      const rows = await sql`
        SELECT user_id, phone, full_name FROM user_profiles WHERE phone = ${phone.e164} LIMIT 1
      `;
      /* Same answer either way: this page must not become a way to find out
         who has an account. */
      if (!rows.length) {
        return json({ ok: true, sent: false, phone: maskDestination("whatsapp", phone.e164), expiresInMinutes: OTP_TTL_MINUTES });
      }

      const profile = rows[0];
      await ensureOtpTable(sql);
      const store = sqlOtpStore(sql);
      const code = generateOtpCode();
      await store.invalidatePrevious(profile.user_id, "whatsapp", phone.e164);
      await store.insert({
        id: crypto.randomUUID(),
        userId: profile.user_id,
        channel: "whatsapp",
        destination: phone.e164,
        codeHash: hashOtpCode(code, phone.e164, "whatsapp"),
        expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString(),
      });

      const sent = await sendOtpMessage({
        channel: "whatsapp",
        destination: phone.e164,
        name: profile.full_name || "",
        code,
        expiresMinutes: OTP_TTL_MINUTES,
      });

      if (sent?.skipped) {
        return badRequest(
          "WhatsApp codes aren't switched on yet. Please message us on WhatsApp and we will reset it for you.",
          503,
        );
      }
      if (!sent?.ok) {
        return badRequest("We could not send the code to that number. Check it, or message us and we will help.", 502);
      }
      return json({
        ok: true,
        sent: true,
        phone: maskDestination("whatsapp", phone.e164),
        expiresInMinutes: OTP_TTL_MINUTES,
      });
    }

    /* ---------- code + new password, then signed in ---------- */
    if (action === "recover-verify") {
      const phone = readPhone(body.phone);
      if (phone.error) return badRequest(phone.error);
      const code = String(body.code ?? "").trim();
      const password = String(body.password ?? "");
      if (!/^\d{6}$/.test(code)) return badRequest("Enter the 6-digit code we sent you.");
      const problem = passwordProblem(password);
      if (problem) return badRequest(problem);

      await ensureUserProfilesTable(sql);
      const rows = await sql`
        SELECT user_id, phone, full_name FROM user_profiles WHERE phone = ${phone.e164} LIMIT 1
      `;
      if (!rows.length) return badRequest("That code is not valid for this number.", 400);

      const profile = rows[0];
      await ensureOtpTable(sql);
      const store = sqlOtpStore(sql);
      const row = await store.latest(profile.user_id, "whatsapp", phone.e164);
      if (!row) return badRequest("No active code — request a new one first.");
      if (new Date(row.expires_at) <= new Date()) return badRequest("That code has expired. Request a new one.");

      const expected = hashOtpCode(code, phone.e164, "whatsapp");
      if (!timingSafeTextEqual(expected, String(row.code_hash || ""))) {
        const attempts = Number(row.attempts || 0) + 1;
        await store.recordAttempt(row.id, attempts);
        return badRequest(attempts >= OTP_MAX_ATTEMPTS
          ? "Too many incorrect tries. Request a new code."
          : `That code doesn't match. ${Math.max(0, OTP_MAX_ATTEMPTS - attempts)} ${OTP_MAX_ATTEMPTS - attempts === 1 ? "try" : "tries"} left.`);
      }

      await store.consume(row.id);
      const updated = await sql`
        UPDATE user_profiles
        SET password_hash = ${hashPassword(password)},
            phone_verified_at = NOW(),
            updated_at = NOW()
        WHERE user_id = ${profile.user_id}
        RETURNING user_id, phone, email, full_name, country, notification_preference,
                  phone_verified_at, email_verified_at, role, created_at, updated_at
      `;
      const fresh = updated[0];
      await pruneExpiredSessions(sql);
      const { token } = await createSession(sql, fresh, req);
      return withCookie({ ok: true, created: false, user: shape(fresh) }, serializeSessionCookie(token));
    }

    /* ---------- change the password while signed in ---------- */
    if (action === "change-password") {
      const auth = await requireUser(req);
      if (auth.error) return auth.error;

      const current = String(body.currentPassword ?? "");
      const next = String(body.password ?? "");
      const problem = passwordProblem(next);
      if (problem) return badRequest(problem);

      await ensureUserProfilesTable(sql);
      const rows = await sql`
        SELECT password_hash FROM user_profiles WHERE user_id = ${auth.profile.user_id} LIMIT 1
      `;
      if (!rows.length) return badRequest("Your account could not be found.", 404);
      if (!rows[0].password_hash) {
        return json({
          ok: false,
          code: "needs_verification",
          error: "This account has no password yet. Use “Send me a WhatsApp code” to set one.",
        }, 409);
      }
      if (!verifyPassword(current, rows[0].password_hash)) {
        return badRequest("Your current password is incorrect.", 401);
      }

      await sql`
        UPDATE user_profiles SET password_hash = ${hashPassword(next)}, updated_at = NOW()
        WHERE user_id = ${auth.profile.user_id}
      `;
      return json({ ok: true });
    }

    if (action === "signout") {
      await destroySession(sql, req);
      return withCookie({ ok: true }, clearSessionCookie());
    }

    return badRequest("Unknown action.");
  } catch (err) {
    console.error("account:", err);
    return badRequest("Could not complete that just now. Please try again.", 500);
  }
};
