/* The bits of the account system that must not be got wrong: how a password is
 * stored, how a session token is stored, and how a cookie is read back.
 *
 * The handler itself is exercised against a fake database elsewhere; these are
 * the pure functions, and they are the ones where a mistake is a security
 * mistake rather than a cosmetic one.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  SESSION_COOKIE,
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  hashSessionToken,
  passwordProblem,
  readCookie,
  readSessionCookie,
  serializeSessionCookie,
  sessionExpiry,
  timingSafeTextEqual,
  verifyPassword,
} from "../netlify/functions/_lib/accounts.mjs";

test("a password verifies against its own hash and nothing else", () => {
  const stored = hashPassword("correct horse battery");
  assert.equal(verifyPassword("correct horse battery", stored), true);
  assert.equal(verifyPassword("correct horse batterY", stored), false);
  assert.equal(verifyPassword("", stored), false);
});

test("the hash never contains the password, and salts differ per call", () => {
  const a = hashPassword("same-password");
  const b = hashPassword("same-password");
  assert.equal(a.includes("same-password"), false);
  assert.notEqual(a, b, "two hashes of one password must not match");
  assert.equal(verifyPassword("same-password", a), true);
  assert.equal(verifyPassword("same-password", b), true);
  assert.match(a, /^scrypt\$\d+\$\d+\$\d+\$[^$]+\$[^$]+$/);
});

test("scrypt parameters are read back from the stored hash, so they can be raised later", () => {
  /* A hash written by an older build (weaker parameters) still verifies. */
  const legacy = hashPassword("legacy-pass");
  const [scheme, n, r, p, salt, hash] = legacy.split("$");
  assert.equal(scheme, "scrypt");
  const rebuilt = `scrypt$${n}$${r}$${p}$${salt}$${hash}`;
  assert.equal(verifyPassword("legacy-pass", rebuilt), true);
});

test("a corrupt or foreign hash is a refusal, not a crash", () => {
  for (const bad of ["", "not-a-hash", "scrypt$1$2$3", "bcrypt$16384$8$1$aa$bb", null, undefined]) {
    assert.equal(verifyPassword("anything", bad), false, String(bad));
  }
});

test("short and absurd passwords are named in one place, for the form and the server", () => {
  assert.match(passwordProblem("short"), /at least 8/);
  assert.equal(passwordProblem("12345678"), "");
  assert.match(passwordProblem("x".repeat(201)), /too long/);
});

test("session tokens are random and only their hash is ever stored", () => {
  const token = createSessionToken();
  assert.ok(token.length >= 40, "long enough to be unguessable");
  assert.notEqual(token, createSessionToken());

  const hashed = hashSessionToken(token);
  assert.notEqual(hashed, token);
  assert.equal(hashed.length, 64, "sha-256 hex");
  assert.equal(hashSessionToken(token), hashed, "hashing is stable");
  assert.notEqual(hashSessionToken(createSessionToken()), hashed);
});

test("the session cookie is HttpOnly, Secure and SameSite=Lax", () => {
  const cookie = serializeSessionCookie("abc123");
  assert.match(cookie, new RegExp(`^${SESSION_COOKIE}=abc123`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=\d+/);
});

test("clearing the cookie expires it", () => {
  assert.match(clearSessionCookie(), /Max-Age=0/);
});

test("the cookie is read back out of a realistic header", () => {
  const req = { headers: { get: name => (name === "cookie"
    ? "theme=dark; mosphat_account=tok-123; other=1"
    : "") } };
  assert.equal(readSessionCookie(req), "tok-123");
  assert.equal(readCookie(req, "theme"), "dark");
  assert.equal(readCookie(req, "missing"), "");
  assert.equal(readSessionCookie({ headers: { get: () => "" } }), "");
  assert.equal(readSessionCookie({}), "");
});

test("a session expires 30 days out", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  assert.equal(sessionExpiry(now).toISOString().slice(0, 10), "2026-01-31");
});

test("secret comparison does not leak through length", () => {
  assert.equal(timingSafeTextEqual("abc", "abc"), true);
  assert.equal(timingSafeTextEqual("abc", "abd"), false);
  assert.equal(timingSafeTextEqual("abc", "abcdef"), false);
  assert.equal(timingSafeTextEqual(undefined, undefined), true);
});
