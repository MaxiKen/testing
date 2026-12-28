/* The auth proxy's sign-out: the browser session must end whatever the
   upstream service answers. A sign-out whose clearing cookies were lost used
   to leave the session cookie in the jar, so the next /api/me quietly signed
   the guest straight back in — "Log out" appeared to do nothing. */
import test from "node:test";
import assert from "node:assert/strict";

process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";

const { default: handler } = await import("../netlify/functions/auth.mjs");
const { fakeRequest } = await import("./helpers/env.mjs");

const SITE = "https://mosphatluxuryapartment.com";
const COOKIE = "better-auth.session_token=abc123; better-auth.session_data=xyz789";
const originalFetch = globalThis.fetch;

test.afterEach(() => { globalThis.fetch = originalFetch; });

function signOutRequest() {
  return fakeRequest(`${SITE}/api/auth/sign-out`, {
    method: "POST",
    headers: { origin: SITE, cookie: COOKIE },
  });
}

function upstreamResponse(status, setCookies) {
  const headers = new Headers({ "content-type": "application/json" });
  for (const c of setCookies) headers.append("set-cookie", c);
  return new Response(JSON.stringify({ success: status < 400 }), { status, headers });
}

function expiredNames(res) {
  return res.headers.getSetCookie().filter((c) => c.includes("Max-Age=0"));
}

test("sign-out expires every session cookie the browser sent, at Path=/", async () => {
  globalThis.fetch = async () =>
    upstreamResponse(200, [
      "better-auth.session_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly",
    ]);

  const res = await handler(signOutRequest());
  assert.equal(res.status, 200);

  const cleared = expiredNames(res);
  for (const name of ["better-auth.session_token", "better-auth.session_data"]) {
    assert.ok(
      cleared.some((c) => c.startsWith(`${name}=;`) && c.includes("Path=/;")),
      `expected a Path=/ expiry for ${name}, got: ${JSON.stringify(cleared)}`,
    );
    assert.ok(cleared.some((c) => c.startsWith(`${name}=;`) && c.includes("Path=/api/auth;")));
  }
});

test("sign-out still expires the cookies when the upstream call fails", async () => {
  globalThis.fetch = async () => upstreamResponse(500, []);

  const res = await handler(signOutRequest());
  assert.equal(res.status, 500, "the upstream status is preserved");

  const cleared = expiredNames(res);
  assert.ok(cleared.some((c) => c.startsWith("better-auth.session_token=;")));
  assert.ok(cleared.some((c) => c.startsWith("better-auth.session_data=;")));
});

test("sign-out still expires the cookies when the upstream is unreachable", async () => {
  globalThis.fetch = async () => { throw new Error("network down"); };

  const res = await handler(signOutRequest());
  assert.equal(res.status, 502);

  const cleared = expiredNames(res);
  assert.ok(cleared.some((c) => c.startsWith("better-auth.session_token=;")));
});

test("the expiry cookies are Secure on an https site", async () => {
  globalThis.fetch = async () => upstreamResponse(200, []);

  const res = await handler(signOutRequest());
  for (const c of expiredNames(res)) assert.match(c, /; Secure$/, c);
});

test("non-sign-out auth replies pass their cookies through untouched", async () => {
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    return upstreamResponse(200, [
      "better-auth.session_token=abc123; Path=/; HttpOnly; SameSite=Lax",
    ]);
  };

  const res = await handler(fakeRequest(`${SITE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { origin: SITE, "content-type": "application/json" },
    body: { email: "guest@example.com", password: "password123" },
  }));

  assert.equal(res.status, 200);
  assert.deepEqual(seen, ["https://auth.example.com/sign-in/email"]);
  assert.deepEqual(res.headers.getSetCookie(), [
    "better-auth.session_token=abc123; Path=/; HttpOnly; SameSite=Lax",
  ]);
});
