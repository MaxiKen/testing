/* Contact verification by one-time code (OTP).
 *
 * A guest chooses how booking updates reach them (WhatsApp, SMS or email — see
 * user_profiles.notification_preference), then proves they own that number or
 * inbox: we send a 6-digit code there, they type it back here, and only then is
 * the contact marked verified. Codes expire in 10 minutes and die after 5 wrong
 * tries or one success; only a hash of each code is kept, signed with
 * OTP_SIGNING_KEY (see _lib/env.mjs). Delivery goes through
 * _lib/notifications.mjs — Sendchamp for WhatsApp and SMS, Brevo for email —
 * all quiet no-ops until the owner connects the real keys, in which case
 * requesting a code answers 503 instead of pretending a code is on its way.
 *
 * POST /api/otp  { action: "request", channel?: "whatsapp" | "sms" | "email" }
 * POST /api/otp  { action: "verify", channel?, code: "123456" }
 * Signed-in guests only; the destination is always the account's own email
 * or the number already saved on their profile. */

import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { requireUser } from "./_lib/auth.mjs";
import { badRequest, getDatabaseUrl, getOtpKey, json } from "./_lib/env.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import { sendOtpMessage } from "./_lib/notifications.mjs";
import { parsePhoneNumber } from "./_lib/validate.mjs";
import { timingSafeTextEqual } from "./_lib/accounts.mjs";
import { shapeProfile } from "./me.mjs";

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;

/* WhatsApp is the default; SMS is the channel a guest can switch to; email only
   works for an account that has added an address. */
export const OTP_CHANNELS = ["whatsapp", "sms", "email"];

export function generateOtpCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

export function hashOtpCode(code, destination, channel) {
  return crypto.createHmac("sha256", getOtpKey())
    .update(`${channel}:${String(destination).trim().toLowerCase()}:${String(code).trim()}`)
    .digest("hex");
}

export async function ensureOtpTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email')),
      destination TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  /* Existing databases: widen the channel check from whatsapp/email to include
     SMS without losing the rows already there. */
  await sql`ALTER TABLE otp_challenges DROP CONSTRAINT IF EXISTS otp_challenges_channel_check`;
  await sql`
    DO $$
    BEGIN
      ALTER TABLE otp_challenges ADD CONSTRAINT otp_challenges_channel_check
        CHECK (channel IN ('whatsapp', 'sms', 'email'));
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `;
  await sql`CREATE INDEX IF NOT EXISTS otp_challenges_user_idx ON otp_challenges (user_id, channel, created_at DESC)`;
}

export function maskDestination(channel, destination) {
  const value = String(destination || "");
  if (channel === "email") {
    const [local, domain] = value.split("@");
    return domain ? `${(local[0] || "*")}***@${domain}` : "***";
  }
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `+•••${digits.slice(-4)}` : "+•••";
}

/* Where a code for this profile/channel would go. Email is the optional
   address on the account (receipts only); WhatsApp and SMS both go to the
   phone number that IS the account, parsed back to E.164. */
export function otpDestination(profile, channel) {
  if (channel === "email") {
    const email = String(profile.email || "").trim().toLowerCase();
    return email ? { destination: email } : { error: "Add an email address to your account first." };
  }
  const parsed = parsePhoneNumber(profile.phone || "");
  if (!parsed.valid) return { error: "Add a valid phone number to your profile first, then request a code." };
  return { destination: parsed.e164 };
}

/* SQL-backed store. The pure request/verify cores below take any store with
   this shape, which is what the tests drive with an in-memory fake. */
export function sqlOtpStore(sql) {
  return {
    async invalidatePrevious(userId, channel, destination) {
      await sql`
        UPDATE otp_challenges SET consumed_at = NOW()
        WHERE user_id = ${userId} AND channel = ${channel} AND destination = ${destination} AND consumed_at IS NULL
      `;
    },
    async insert(row) {
      await sql`
        INSERT INTO otp_challenges (id, user_id, channel, destination, code_hash, expires_at)
        VALUES (${row.id}, ${row.userId}, ${row.channel}, ${row.destination}, ${row.codeHash}, ${row.expiresAt})
      `;
    },
    async latest(userId, channel, destination) {
      const rows = await sql`
        SELECT * FROM otp_challenges
        WHERE user_id = ${userId} AND channel = ${channel} AND destination = ${destination} AND consumed_at IS NULL
        ORDER BY created_at DESC LIMIT 1
      `;
      return rows[0] || null;
    },
    async recordAttempt(id, attempts) {
      await sql`
        UPDATE otp_challenges
        SET attempts = ${attempts}, consumed_at = ${attempts >= OTP_MAX_ATTEMPTS ? new Date().toISOString() : null}
        WHERE id = ${id}
      `;
    },
    async consume(id) {
      await sql`UPDATE otp_challenges SET consumed_at = NOW() WHERE id = ${id}`;
    },
    async markVerified(userId, channel) {
      if (channel === "email") {
        await sql`UPDATE user_profiles SET email_verified_at = NOW(), updated_at = NOW() WHERE user_id = ${userId} RETURNING *`;
      } else {
        await sql`UPDATE user_profiles SET phone_verified_at = NOW(), updated_at = NOW() WHERE user_id = ${userId} RETURNING *`;
      }
    },
  };
}

export async function requestOtpCode({ profile, channel, store, sendImpl = sendOtpMessage, now = new Date(), code = generateOtpCode() }) {
  const resolvedChannel = channel || profile.notification_preference || "whatsapp";
  if (!OTP_CHANNELS.includes(resolvedChannel)) {
    return { ok: false, status: 400, error: "Choose WhatsApp, SMS or email for your verification code." };
  }
  const { destination, error } = otpDestination(profile, resolvedChannel);
  if (error) return { ok: false, status: 400, error };

  await store.invalidatePrevious(profile.user_id, resolvedChannel, destination);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000);
  await store.insert({
    id: crypto.randomUUID(),
    userId: profile.user_id,
    channel: resolvedChannel,
    destination,
    codeHash: hashOtpCode(code, destination, resolvedChannel),
    expiresAt: expiresAt.toISOString(),
  });

  const sent = await sendImpl({
    channel: resolvedChannel,
    destination,
    name: profile.full_name || "",
    code,
    expiresMinutes: OTP_TTL_MINUTES,
  });
  /* The diagnostic trace subsystem went with the Meta client: Sendchamp returns
     one clear status per send, and the reason is logged by _lib/sendchamp.mjs. */
  const trace = null;
  if (sent?.skipped) {
    return {
      ok: false, status: 503, skipped: true, trace,
      error: "Verification codes aren't switched on yet. Please message us on WhatsApp and we will verify your contact manually.",
    };
  }
  if (!sent?.ok) {
    return { ok: false, status: 502, trace, error: `We could not send the code. Please try again in a moment.` };
  }
  return {
    ok: true, status: 200, channel: resolvedChannel,
    destinationMasked: maskDestination(resolvedChannel, destination),
    expiresInMinutes: OTP_TTL_MINUTES, delivery: sent, trace,
  };
}

export async function verifyOtpCode({ profile, channel, code, store, now = new Date() }) {
  const resolvedChannel = channel || profile.notification_preference || "whatsapp";
  if (!OTP_CHANNELS.includes(resolvedChannel)) {
    return { ok: false, status: 400, error: "Choose WhatsApp, SMS or email for your verification code." };
  }
  const cleanCode = String(code ?? "").trim();
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false, status: 400, error: "Enter the 6-digit code we sent you." };
  const { destination, error } = otpDestination(profile, resolvedChannel);
  if (error) return { ok: false, status: 400, error };

  const row = await store.latest(profile.user_id, resolvedChannel, destination);
  if (!row) return { ok: false, status: 400, error: "No active code — request a new one first." };
  if (new Date(row.expires_at) <= now) return { ok: false, status: 400, error: "That code has expired. Request a new one." };

  const expected = hashOtpCode(cleanCode, destination, resolvedChannel);
  if (!timingSafeTextEqual(expected, String(row.code_hash || ""))) {
    const attempts = Number(row.attempts || 0) + 1;
    await store.recordAttempt(row.id, attempts);
    return {
      ok: false, status: 400,
      error: attempts >= OTP_MAX_ATTEMPTS
        ? "Too many incorrect tries. Request a new code."
        : "That code doesn't match. Check it and try again.",
      attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - attempts),
    };
  }

  await store.consume(row.id);
  await store.markVerified(profile.user_id, resolvedChannel);
  return {
    ok: true, status: 200, channel: resolvedChannel,
    user: shapeProfile({
      ...profile,
      phone_verified_at: resolvedChannel === "whatsapp" ? now.toISOString() : profile.phone_verified_at,
      email_verified_at: resolvedChannel === "email" ? now.toISOString() : profile.email_verified_at,
    }),
  };
}

export default async (req) => {
  if (String(req.method || "GET").toUpperCase() !== "POST") return badRequest("Method not allowed.", 405);
  const limited = rateLimit(req, { name: "otp", limit: 10, windowMs: 10 * 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("Verification isn't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");

  const sql = neon(dbUrl);
  try {
    await ensureOtpTable(sql);
    const store = sqlOtpStore(sql);
    const channel = body.channel || auth.profile.notification_preference || "whatsapp";
    const result = body.action === "verify"
      ? await verifyOtpCode({ profile: auth.profile, channel, code: body.code, store })
      : await requestOtpCode({ profile: auth.profile, channel, store });
    if (!result.ok) return badRequest(result.error, result.status || 400);
    return json({ ok: true, ...result, delivery: undefined, trace: undefined });
  } catch (err) {
    console.error("otp:", err);
    return badRequest("Could not complete verification. Please try again.", 500);
  }
};
