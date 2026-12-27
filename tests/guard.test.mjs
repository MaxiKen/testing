/* The two defences every public endpoint shares (netlify/functions/_lib/guard.mjs):
   a request from another site is refused, and one address cannot hammer an
   endpoint forever. */
import test from "node:test";
import assert from "node:assert/strict";

import { rateLimit, rejectCrossOrigin } from "../netlify/functions/_lib/guard.mjs";
import { fakeRequest } from "./helpers/env.mjs";

const SITE = "https://mosphatluxuryapartment.com";

test("a same-origin write is allowed", () => {
  const req = fakeRequest(`${SITE}/api/bookings`, {
    method: "POST",
    headers: { origin: SITE, "content-type": "application/json" },
    body: {},
  });
  assert.equal(rejectCrossOrigin(req), null);
});

test("a write from another site is refused", () => {
  const req = fakeRequest(`${SITE}/api/bookings`, {
    method: "POST",
    headers: { origin: "https://evil.example", "content-type": "text/plain" },
    body: {},
  });
  const res = rejectCrossOrigin(req);
  assert.ok(res, "expected a response");
  assert.equal(res.status, 403);
});

test("a request with no Origin header is left alone", () => {
  // curl, a server-to-server call, the Paystack webhook (which has its own HMAC).
  const req = fakeRequest(`${SITE}/api/bookings`, { method: "POST", body: {} });
  assert.equal(rejectCrossOrigin(req), null);
});

test("reads are never blocked by the origin check", () => {
  const req = fakeRequest(`${SITE}/api/availability?apartmentId=1`, { headers: { origin: "https://evil.example" } });
  assert.equal(rejectCrossOrigin(req), null);
});

test("rateLimit lets a caller through up to the limit, then answers 429", async () => {
  const make = () => fakeRequest(`${SITE}/api/newsletter`, {
    method: "POST",
    headers: { "x-nf-client-connection-ip": "203.0.113.9" },
    body: {},
  });
  const options = { name: "test-newsletter", limit: 2, windowMs: 60_000 };

  assert.equal(rateLimit(make(), options), null);
  assert.equal(rateLimit(make(), options), null);

  const blocked = rateLimit(make(), options);
  assert.ok(blocked, "the third call must be refused");
  assert.equal(blocked.status, 429);

  const body = await blocked.json();
  assert.equal(body.ok, false);
  assert.match(body.error, /Too many requests/i);
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
});

test("each address gets its own allowance", () => {
  const options = { name: "test-separate", limit: 1, windowMs: 60_000 };
  const from = ip => fakeRequest(`${SITE}/api/newsletter`, {
    method: "POST",
    headers: { "x-nf-client-connection-ip": ip },
    body: {},
  });

  assert.equal(rateLimit(from("198.51.100.1"), options), null);
  assert.equal(rateLimit(from("198.51.100.2"), options), null, "a different address is not punished");
  assert.equal(rateLimit(from("198.51.100.1"), options).status, 429);
});
