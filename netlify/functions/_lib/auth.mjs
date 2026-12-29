import { neon } from "@neondatabase/serverless";
import { getAuthConfig, getDatabaseUrl, json } from "./env.mjs";

function parseAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || "";
  return new Set(
    raw
      .split(",")
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function ensureUserProfilesTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT,
      phone TEXT,
      country TEXT DEFAULT 'Nigeria',
      notification_preference TEXT NOT NULL DEFAULT 'whatsapp' CHECK (notification_preference IN ('whatsapp', 'email')),
      phone_verified_at TIMESTAMPTZ,
      email_verified_at TIMESTAMPTZ,
      id_type TEXT,
      id_number TEXT,
      role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'admin')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  /* Existing databases: add contact-verification columns in place. */
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS notification_preference TEXT NOT NULL DEFAULT 'whatsapp'`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS id_type TEXT`;
  await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS id_number TEXT`;
}

export async function getSession(req) {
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

export async function getOrCreateProfile(user) {
  const dbUrl = getDatabaseUrl();
  const email = String(user.email || "").trim().toLowerCase();
  const isBootstrapAdmin = parseAdminEmails().has(email);

  if (!dbUrl) {
    return {
      user_id: user.id || email,
      email,
      full_name: user.name || "",
      phone: "",
      country: "Nigeria",
      notification_preference: "whatsapp",
      phone_verified_at: null,
      email_verified_at: null,
      id_type: null,
      id_number: null,
      role: isBootstrapAdmin ? "admin" : "guest",
    };
  }

  const sql = neon(dbUrl);
  await ensureUserProfilesTable(sql);

  const existing = await sql`
    SELECT user_id, email, full_name, phone, country, notification_preference, phone_verified_at, email_verified_at, id_type, id_number, role, created_at, updated_at
    FROM user_profiles
    WHERE user_id = ${user.id || email} OR LOWER(email) = ${email}
    LIMIT 1
  `;

  if (existing.length) {
    const profile = existing[0];
    if (isBootstrapAdmin && profile.role !== "admin") {
      const updated = await sql`
        UPDATE user_profiles
        SET role = 'admin', updated_at = NOW()
        WHERE user_id = ${profile.user_id}
        RETURNING user_id, email, full_name, phone, country, notification_preference, phone_verified_at, email_verified_at, id_type, id_number, role, created_at, updated_at
      `;
      return updated[0];
    }
    return profile;
  }

  const role = isBootstrapAdmin ? "admin" : "guest";
  const inserted = await sql`
    INSERT INTO user_profiles (user_id, email, full_name, role)
    VALUES (${user.id || email}, ${email}, ${user.name || ""}, ${role})
    RETURNING user_id, email, full_name, phone, country, notification_preference, phone_verified_at, email_verified_at, id_type, id_number, role, created_at, updated_at
  `;
  return inserted[0];
}

export async function requireUser(req) {
  const session = await getSession(req);
  if (!session) {
    return { error: json({ ok: false, error: "Authentication required." }, 401) };
  }
  const profile = await getOrCreateProfile(session.user);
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
