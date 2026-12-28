/* Reads must not share the strict write budget. Reviews limited every
   request — reads included — to 5/hour per IP, so a few admin panel opens
   (each one fetches reviews) exhausted it and the panel reported
   "Reviews didn't load" (429). Newsletter had the same shape for its
   subscriber list. Writes stay strictly limited; reads get their own bucket.

   No DATABASE_URL is set here on purpose: both handlers answer 500 after the
   limiter when it is missing, which is exactly the signal that a request
   passed the limiter — 429 is the failure this file guards against. */
import test from "node:test";
import assert from "node:assert/strict";

const savedDbUrl = process.env.DATABASE_URL;
delete process.env.DATABASE_URL;
test.after(() => {
  if (savedDbUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = savedDbUrl;
});

const { default: reviews } = await import("../netlify/functions/reviews.mjs");
const { default: newsletter } = await import("../netlify/functions/newsletter.mjs");
const { fakeRequest } = await import("./helpers/env.mjs");

const SITE = "https://mosphatluxuryapartment.com";

function req(path, method, ip) {
  return fakeRequest(`${SITE}${path}`, {
    method,
    headers: { origin: SITE, "x-nf-client-connection-ip": ip },
    ...(method === "GET" ? {} : { body: {} }),
  });
}

test("reviews: repeated reads are not rate-limited like writes", async () => {
  const ip = "203.0.113.10";
  for (let i = 0; i < 10; i++) {
    const res = await reviews(req("/api/reviews", "GET", ip));
    assert.equal(res.status, 500, `read ${i + 1} should pass the limiter (no DB in test), got ${res.status}`);
  }
});

test("reviews: writes keep the strict 5/hour limit, shared by POST and DELETE", async () => {
  const ip = "203.0.113.11";
  for (let i = 0; i < 5; i++) {
    const res = await reviews(req("/api/reviews", "POST", ip));
    assert.equal(res.status, 500, `write ${i + 1} should pass the limiter, got ${res.status}`);
  }
  const sixth = await reviews(req("/api/reviews", "POST", ip));
  assert.equal(sixth.status, 429);
  const del = await reviews(req("/api/reviews?id=x", "DELETE", ip));
  assert.equal(del.status, 429, "DELETE draws from the same write budget");
});

test("newsletter: repeated reads are not rate-limited like writes", async () => {
  const ip = "203.0.113.12";
  for (let i = 0; i < 10; i++) {
    const res = await newsletter(req("/api/newsletter", "GET", ip));
    assert.equal(res.status, 500, `read ${i + 1} should pass the limiter (no DB in test), got ${res.status}`);
  }
});

test("newsletter: writes keep the strict 5/10min limit", async () => {
  const ip = "203.0.113.13";
  for (let i = 0; i < 5; i++) {
    const res = await newsletter(req("/api/newsletter", "POST", ip));
    assert.equal(res.status, 500, `write ${i + 1} should pass the limiter, got ${res.status}`);
  }
  const sixth = await newsletter(req("/api/newsletter", "POST", ip));
  assert.equal(sixth.status, 429);
});
