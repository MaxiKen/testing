/* The shared rules, and the "an unpaid booking still holds its nights" rule that
   the calendar and the booking endpoint must both apply. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  LIMITS,
  checkStay,
  isEmail,
  isGuestCount,
  isISODate,
  isName,
  isNotes,
  isPhone,
  isReference,
  nightsBetween,
  normalizeEmail,
  normalizePhone,
} from "../shared/validation.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => readFileSync(join(ROOT, path), "utf8");

test("email: the shapes a guest actually types", () => {
  for (const good of ["ada@example.com", "ada.obi@mail.co.uk", "A@B.CO", "a+b@example.ng"]) {
    assert.equal(isEmail(good), true, `${good} should be accepted`);
  }
  for (const bad of ["", "ada", "ada@", "@example.com", "ada@example", "ada @example.com", "ada@exa mple.com", "ada@@example.com"]) {
    assert.equal(isEmail(bad), false, `${bad} should be rejected`);
  }
  assert.equal(isEmail("a".repeat(LIMITS.emailMax) + "@x.co"), false, "absurdly long addresses are rejected");
  assert.equal(normalizeEmail("  Ada@Example.COM "), "ada@example.com");
});

test("Nigerian phone numbers in every shape guests write them", () => {
  for (const good of ["0810 007 2678", "+2348100072678", "2348100072678", "0810-007-2678"]) {
    assert.equal(isPhone(good), true, `${good} should be accepted`);
  }
  for (const bad of ["", "12345", "not a phone", "+2348100072678901234"]) {
    assert.equal(isPhone(bad), false, `${bad} should be rejected`);
  }
  assert.equal(normalizePhone("0810 007 2678"), "+2348100072678");
  assert.equal(normalizePhone("+2348100072678"), "+2348100072678");
});

test("names, notes and references stay inside sane limits", () => {
  assert.equal(isName("Ada Obi"), true);
  assert.equal(isName("A"), false);
  assert.equal(isName("x".repeat(LIMITS.nameMax + 1)), false);
  assert.equal(isNotes("x".repeat(LIMITS.notesMax)), true);
  assert.equal(isNotes("x".repeat(LIMITS.notesMax + 1)), false);
  assert.equal(isReference("MA-ABC123"), true);
  assert.equal(isReference("abc"), false);
  assert.equal(isReference("DROP TABLE"), false);
});

test("dates are real calendar dates, not just the right shape", () => {
  assert.equal(isISODate("2026-12-26"), true);
  assert.equal(isISODate("2026-02-30"), false, "30 February is not a date");
  assert.equal(isISODate("2026-13-01"), false);
  assert.equal(isISODate("26/12/2026"), false);
  assert.equal(isISODate(""), false);
});

test("a stay is ordered, not in the past and not absurd", () => {
  const today = "2026-12-26";
  assert.equal(checkStay({ checkIn: "2026-12-26", checkOut: "2026-12-28", today }), "");
  assert.match(checkStay({ checkIn: "2026-12-28", checkOut: "2026-12-26", today }), /after check-in/);
  assert.match(checkStay({ checkIn: "2026-12-25", checkOut: "2026-12-27", today }), /in the past/);
  assert.match(checkStay({ checkIn: "2026-12-26", checkOut: "2027-06-26", today }), /longer than 90/);
  assert.match(checkStay({ checkIn: "bad", checkOut: "2026-12-27", today }), /YYYY-MM-DD/);
  assert.equal(nightsBetween("2026-12-26", "2026-12-29"), 3);
});

test("guest counts are whole numbers inside the limit", () => {
  assert.equal(isGuestCount(2), true);
  assert.equal(isGuestCount(1), true);
  assert.equal(isGuestCount(0), false);
  assert.equal(isGuestCount(2.5), false);
  assert.equal(isGuestCount(LIMITS.guestsMax + 1), false);
});

test("both the booking endpoint and the calendar use the same nights predicate", () => {
  const predicate = "status IN ('confirmed', 'checked_in') OR (status = 'pending' AND expires_at > NOW())";
  const bookings = read("netlify/functions/bookings.mjs");
  const availability = read("netlify/functions/availability.mjs");

  assert.ok(bookings.includes(predicate), "the booking endpoint no longer uses TAKES_NIGHTS");
  assert.match(bookings, /export const TAKES_NIGHTS = /);
  assert.match(availability, /import \{ TAKES_NIGHTS \} from "\.\/bookings\.mjs"/, "the calendar must use the same predicate, not a copy");
  assert.match(availability, /sql\.unsafe\(TAKES_NIGHTS\)/, "the predicate is applied to the availability query");
});

test("a new booking holds its nights, and payment or cancellation releases the hold", () => {
  const bookings = read("netlify/functions/bookings.mjs");
  assert.match(bookings, /expires_at TIMESTAMPTZ/, "the column exists");
  assert.match(bookings, /expires_at\)\s*\n?\s*VALUES[\s\S]*?NOW\(\) \+/, "a new booking sets a hold");
  assert.match(bookings, /export const HOLD_MINUTES = \d+/, "the hold length is named, not magic");

  for (const file of ["netlify/functions/paystack-verify.mjs", "netlify/functions/paystack-webhook.mjs"]) {
    const code = read(file);
    assert.match(code, /expires_at = NULL/, `${file}: a confirmed booking must drop its hold`);
  }
});

test("the browser and the server import the same rules", () => {
  assert.match(read("assets/js/utils/validators.js"), /from "\.\.\/\.\.\/\.\.\/shared\/validation\.mjs"/);
  assert.match(read("netlify/functions/_lib/validate.mjs"), /from "\.\.\/\.\.\/\.\.\/shared\/validation\.mjs"/);
});
