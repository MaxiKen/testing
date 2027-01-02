/* Who the guest is, without an email address and without Neon Auth.
 *
 * The site used to key every account on an email, with WhatsApp numbers bolted
 * on through a placeholder address and a separate auth provider's phone plugin.
 * A phone number is now the identity: this file owns the password hash, the
 * session token and the cookie that carries it.
 *
 * Deliberate choices:
 *
 * - scrypt, not a bare SHA. node:crypto has it built in, so there is no new
 *   dependency and no native build step on Netlify. The parameters are stored
 *   inside the hash string, so they can be raised later without invalidating
 *   every existing password.
 * - Session tokens are random, and only their SHA-256 hash is stored. A leaked
 *   database dump therefore cannot be replayed as a live session.
 * - The cookie is HttpOnly (JavaScript cannot read it), Secure (HTTPS only),
 *   SameSite=Lax (sent on ordinary navigation, not on cross-site form posts).
 * - Comparison of anything secret goes through timingSafeTextEqual.
 */

import crypto from "node:crypto";

export const SESSION_COOKIE = "mosphat_account";
export const SESSION_TTL_DAYS = 30;
const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;

/* Cost parameters for new hashes. 16384/8/1 is roughly 50–100 ms per hash on a
   Netlify function's CPU — slow enough to make guessing expensive, fast enough
   that a sign-in does not feel broken. */
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;

/* Constant-time comparison via hashed digests, so the length of the supplied
   value cannot be probed byte by byte. */
export function timingSafeTextEqual(a, b) {
  const left = crypto.createHash("sha256").update(String(a ?? "")).digest();
  const right = crypto.createHash("sha256").update(String(b ?? "")).digest();
  return crypto.timingSafeEqual(left, right);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(String(password), salt, KEY_LEN, {
    N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

/* Reads the parameters back out of the stored string, so a hash written by an
   older build keeps verifying after the defaults above change. */
export function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const N = Number(n);
  const rr = Number(r);
  const pp = Number(p);
  if (!Number.isInteger(N) || !Number.isInteger(rr) || !Number.isInteger(pp)) return false;
  let expected;
  let actual;
  try {
    expected = Buffer.from(hashB64, "base64");
    actual = crypto.scryptSync(String(password), Buffer.from(saltB64, "base64"), expected.length, {
      N, r: rr, p: pp,
    });
  } catch {
    return false;
  }
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

/* A password nobody can type is still a password: refuse the obvious ones and
   keep the length floor in one place, so the form and the server agree. */
export const MIN_PASSWORD_LENGTH = 8;
export function passwordProblem(password) {
  const value = String(password ?? "");
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (value.length > 200) return "That password is too long.";
  return "";
}

export function createSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashSessionToken(token) {
  return crypto.createHash("sha256").update(String(token ?? "")).digest("hex");
}

export function sessionExpiry(now = new Date()) {
  return new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
}

export function serializeSessionCookie(token, { maxAgeSeconds = SESSION_TTL_SECONDS } = {}) {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ].join("; ");
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

/* Reads one cookie out of a Cookie header without assuming a parser exists. */
export function readCookie(req, name = SESSION_COOKIE) {
  const header = req?.headers?.get ? req.headers.get("cookie") : "";
  if (!header) return "";
  for (const part of String(header).split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    return part.slice(index + 1).trim();
  }
  return "";
}

export function readSessionCookie(req) {
  return readCookie(req, SESSION_COOKIE);
}
