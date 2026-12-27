import { neon } from "@neondatabase/serverless";
import { getAuthConfig, getDatabaseUrl, json } from "./env.mjs";
import { ensureOnce } from "./db.mjs";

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
      role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'admin')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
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
    /* Bounded: if the auth service is slow, the endpoint that asked must answer
       ("please sign in") instead of hanging until the platform kills it with a
       bare 502. Treated as "no session", which is what a lost cookie means. */
    const res = await fetch(`${baseUrl}/get-session`, {
      method: "GET",
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(4000),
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
      role: isBootstrapAdmin ? "admin" : "guest",
    };
  }

  const sql = neon(dbUrl);
  /* Once per instance. This used to run on every signed-in request — a DDL round
     trip ahead of every /api/me, which is the first request on every page. */
  await ensureOnce("user_profiles", () => ensureUserProfilesTable(sql));

  const existing = await sql`
    SELECT user_id, email, full_name, phone, country, role, created_at, updated_at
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
        RETURNING user_id, email, full_name, phone, country, role, created_at, updated_at
      `;
      return updated[0];
    }
    return profile;
  }

  const role = isBootstrapAdmin ? "admin" : "guest";
  const inserted = await sql`
    INSERT INTO user_profiles (user_id, email, full_name, role)
    VALUES (${user.id || email}, ${email}, ${user.name || ""}, ${role})
    RETURNING user_id, email, full_name, phone, country, role, created_at, updated_at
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
