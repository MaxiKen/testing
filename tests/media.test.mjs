/* The media proxy: the key check must happen before anything else, and a Range
   header must be understood (a video seeks by asking for bytes). */
import test from "node:test";
import assert from "node:assert/strict";

import handler, { isValidKey, parseRange } from "../netlify/functions/media.mjs";
import { fakeRequest } from "./helpers/env.mjs";

const SITE = "https://mosphatluxuryapartment.com";

test("keys are limited to the uploads/ prefix", () => {
  assert.equal(isValidKey("uploads/2026/photo-1.webp"), true);
  assert.equal(isValidKey("uploads/video.mp4"), true);

  for (const bad of [
    "", "photo.jpg", "/uploads/x.jpg", "uploads/../secrets.json", "uploads//x.jpg",
    "uploads\\x.jpg", "uploads/x.png\u0000", "uploads/" + "a".repeat(500) + ".jpg",
    "uploads/\u0000x.jpg",
  ]) {
    assert.equal(isValidKey(bad), false, `${JSON.stringify(bad)} should be rejected`);
  }
});

test("a bad key is refused before storage is even configured", async () => {
  const res = await handler(fakeRequest(`${SITE}/api/media?key=../etc/passwd`, { method: "GET" }));
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Invalid media key/);
});

test("only GET and HEAD are allowed", async () => {
  const res = await handler(fakeRequest(`${SITE}/api/media?key=uploads/a.jpg`, { method: "POST" }));
  assert.equal(res.status, 405);
});

test("Range headers are passed through, and nonsense is ignored", () => {
  assert.equal(parseRange("bytes=0-1023"), "bytes=0-1023");
  assert.equal(parseRange("bytes=1024-"), "bytes=1024-");
  assert.equal(parseRange("bytes=-2048"), "bytes=-2048");
  assert.equal(parseRange("bytes=200-100"), "", "backwards ranges are dropped");
  assert.equal(parseRange("items=0-1"), "");
  assert.equal(parseRange(""), "");
  assert.equal(parseRange(undefined), "");
});
