/* Sessions and profiles.
 *
 * A guest's session is ours: a random token in an HttpOnly cookie, whose hash
 * is a row in account_sessions (see _lib/accounts.mjs). The profile row in
 * user_profiles is the account — phone number first, email optional.
 *
 * Neon Auth has NOT been ripped out, on purpose. The owner's admin account and
 * any account created before this change still sign in through it, and the
 * admin pages depend on that path. So getSession() tries our cookie first and
 * falls back to Neon, and every caller (bookings, me, admin, otp) keeps the
 * same { session, user, profile } shape it always had.
 *
 * Cleanup this enabled: the Neon phone plugin, its webhook receiver and the
 * whole OTP tracing subsystem are gone, because nothing needs to explain a
 * Meta handshake any more.
 */

import { neon } from "@neondatabase/serverless";
import { getAuthConfig, getDatabaseUrl, json } from "./env.mjs";
import {
  createSessionToken,
  hashSessionToken,
  readSessionCookie,
  sessionExpiry,
} from "./accounts.mjs";

function parseAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || "";
  return new Set(
    raw
      .split(",")
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

/* Phone numbers that get the admin role on first sign-in. Comma separated,
   any format — they are normalised before comparing. */
function parseAdminPhones() {
  const raw = process.env.ADMIN_PHONES || "";
  return new Set(
    raw
      .split(",")
      .map(s => s.replace(/[^\d]/g, ""))
      .filter(Boolean)
  );
}

export function isAdminPhone(phone) {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  return Boolean(digits) && parseAdminPhones().has(digits);
}

export async function ensureUserProfilesTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY,
      phone TEXT,
      email TEXT,
      full_name TEXT,
      country TEXT DEFAULT 'Nigeria',
      password_hash TEXT,
      notification_preference TEXT NOT NULL DEFAULT 'whatsapp' CHECK (notification_preference IN ('whatsapp', 'sms', 'email')),
      phone_verified_at TIMESTAMPTZ,
      email_verified_at TIMESTAMPTZ,
      role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'admin')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  /* Existing databases, in place. Email stops being the identity: it may now be
     empty, and the phone number takes over as the unique key. */
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS password_hash TEXT`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS notification_preference TEXT NOT NULL DEFAULT 'whatsapp'`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ`;
  await sql`ALTER TABLE user_profiles ALTER COLUMN email DROP NOT NULL`;
  /* The old CHECK knew only whatsapp/email; SMS is a channel now. Postgres named
     the inline constraint after the column, so this is its generated name. */
  await sql`ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_notification_preference_check`;
  await sql`
    DO $$
    BEGIN
      ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_notification_preference_check
        CHECK (notification_preference IN ('whatsapp', 'sms', 'email'));
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `;
  /* One account per number, and one per email address. Both are plain unique
     indexes on purpose: Postgres allows many NULLs in a unique index, so an
     admin-created account that has only an email, or a guest who never adds a
     receipts address, both remain possible. */
  /* Older rows stored "" rather than NULL for "no number". An empty string is a
     value, so two of them would collide on the unique index below. */
  try {
    await sql`UPDATE user_profiles SET phone = NULL WHERE phone = ''`;
  } catch (err) {
    console.error("ensureUserProfilesTable: could not normalise empty phones", err?.message || err);
  }
  try {
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_phone_key ON user_profiles (phone)`;
  } catch (err) {
    console.error("ensureUserProfilesTable: could not create the phone index", err?.message || err);
  }
  try {
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_email_key ON user_profiles (email)`;
  } catch (err) {
    console.error("ensureUserProfilesTable: could not create the email index", err?.message || err);
  }
}

export async function ensureAccountSessionsTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS account_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ,
      user_agent TEXT
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS account_sessions_user_idx ON account_sessions (user_id)`;
}

/* The profile columns every caller expects, in one place. */
function shapeUser(profile) {
  return {
    id: profile.user_id,
    phone: profile.phone || "",
    name: profile.full_name || "",
    email: profile.email || "",
  };
}

/* ---------- our sessions ---------- */

export async function createSession(sql, profile, req) {
  await ensureAccountSessionsTable(sql);
  const token = createSessionToken();
  const expiresAt = sessionExpiry();
  await sql`
    INSERT INTO account_sessions (token_hash, user_id, expires_at, user_agent)
    VALUES (${hashSessionToken(token)}, ${profile.user_id}, ${expiresAt.toISOString()}, ${String(req?.headers?.get?.("user-agent") || "").slice(0, 200)})
  `;
  return { token, expiresAt };
}

export async function destroySession(sql, req) {
  const token = readSessionCookie(req);
  if (!token) return false;
  await ensureAccountSessionsTable(sql);
  await sql`DELETE FROM account_sessions WHERE token_hash = ${hashSessionToken(token)}`;
  return true;
}

/* Best-effort cleanup so the table cannot grow for ever. Called on sign-in. */
export async function pruneExpiredSessions(sql) {
  try {
    await sql`DELETE FROM account_sessions WHERE expires_at <= NOW()`;
  } catch { /* not worth failing a sign-in over */ }
}

async function getAccountSession(req, sql) {
  const token = readSessionCookie(req);
  if (!token) return null;
  await ensureAccountSessionsTable(sql);
  const rows = await sql`
    SELECT p.user_id, p.phone, p.email, p.full_name, p.country, p.notification_preference,
           p.phone_verified_at, p.email_verified_at, p.role, p.created_at, p.updated_at
    FROM account_sessions s
    JOIN user_profiles p ON p.user_id = s.user_id
    WHERE s.token_hash = ${hashSessionToken(token)} AND s.expires_at > NOW()
    LIMIT 1
  `;
  if (!rows.length) return null;
  const profile = rows[0];
  /* last_seen_at is a nicety; a failure here must not sign anybody out. */
  sql`UPDATE account_sessions SET last_seen_at = NOW() WHERE token_hash = ${hashSessionToken(token)}`
    .catch(() => {});
  return { source: "account", session: { user: shapeUser(profile) }, user: shapeUser(profile), profile };
}

/* ---------- the Neon fallback (admin, and accounts made before this change) ---------- */

async function getNeonSession(req) {
  const { baseUrl } = getAuthConfig();
  if (!baseUrl) return null;

  const headers = new Headers();
  const cookie = req.headers.get("cookie");
  const authorization = req.headers.get("authorization");
  if (cookie) headers.set("cookie", cookie);
  if (authorization) headers.set("authorization", authorization);
  if (!cookie && !authorization) return null;

  try {
    const res = await fetch(`${baseUrl}/get-session`, {
      method: "GET",
      headers,
      redirect: "manual",
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !data.user || !data.user.email) return null;
    return data;
  } catch {
    return null;
  }
}

/* Our cookie wins; Neon is the fallback. Returns null when nobody is signed in. */
export async function getSession(req) {
  const dbUrl = getDatabaseUrl();
  if (dbUrl) {
    try {
      const sql = neon(dbUrl);
      const mine = await getAccountSession(req, sql);
      if (mine) return mine;
    } catch (err) {
      console.error("getSession: account session lookup failed", err?.message || err);
    }
  }

  const session = await getNeonSession(req);
  if (!session) return null;
  return { source: "neon", session, user: session.user, profile: null };
}

/* Finds or creates the profile for whoever is signed in. Accepts both shapes:
   our accounts arrive with { id, phone, name } and no email; Neon arrives with
   { id, email, name }. */
export async function getOrCreateProfile(user) {
  const dbUrl = getDatabaseUrl();
  const email = String(user.email || "").trim().toLowerCase();
  const phone = String(user.phone || "").trim();
  const isBootstrapAdmin = email ? parseAdminEmails().has(email) : false;
  const role = isBootstrapAdmin || isAdminPhone(phone) ? "admin" : "guest";

  if (!dbUrl) {
    return {
      user_id: user.id || phone || email,
      phone,
      email,
      full_name: user.name || "",
      country: "Nigeria",
      notification_preference: "whatsapp",
      phone_verified_at: null,
      email_verified_at: null,
      role,
    };
  }

  const sql = neon(dbUrl);
  await ensureUserProfilesTable(sql);

  const existing = await sql`
    SELECT user_id, phone, email, full_name, country, notification_preference,
           phone_verified_at, email_verified_at, role, created_at, updated_at
    FROM user_profiles
    WHERE (${user.id || null} IS NOT NULL AND user_id = ${user.id || null})
       OR (${phone || null} IS NOT NULL AND phone = ${phone || null})
       OR (${email || null} IS NOT NULL AND LOWER(email) = ${email || null})
    LIMIT 1
  `;

  if (existing.length) {
    const profile = existing[0];
    if (role === "admin" && profile.role !== "admin") {
      const updated = await sql`
        UPDATE user_profiles
        SET role = 'admin', updated_at = NOW()
        WHERE user_id = ${profile.user_id}
        RETURNING *
      `;
      return updated[0];
    }
    return profile;
  }

  const inserted = await sql`
    INSERT INTO user_profiles (user_id, phone, email, full_name, role)
    VALUES (${user.id || phone || email}, ${phone}, ${email || null}, ${user.name || ""}, ${role})
    RETURNING *
  `;
  return inserted[0];
}

export async function requireUser(req) {
  const session = await getSession(req);
  if (!session) {
    return { error: json({ ok: false, error: "Authentication required." }, 401) };
  }
  const profile = session.profile || await getOrCreateProfile(session.user);
  return { session, user: session.user, profile };
}

export async function requireAdmin(req) {
  const result = await requireUser(req);
  if (result.error) return result;
  if (result.profile.role !== "admin") {
    return { error: json({ ok: false, error: "Admin access required." }, 403) };
  }
  return result;
}
