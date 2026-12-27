/* The server's idea of "today" and of a night.

   Both the availability endpoint and the booking endpoint use these, so a stay
   that is one night long cannot be counted as zero by one and one by the other.
   Abuja is UTC+1 with no daylight saving, so these assertions do not depend on
   the time zone the test machine happens to be in. */
import test from "node:test";
import assert from "node:assert/strict";

import { addDaysISO, expandNights, lagosToday, nightsBetween, toISODate } from "../netlify/functions/_lib/dates.mjs";

test("lagosToday returns a Lagos calendar date, not a UTC one", () => {
  // 23:30 UTC on 1 March is already 00:30 on 2 March in Lagos.
  const late = new Date("2026-03-01T23:30:00Z");
  assert.equal(lagosToday(late), "2026-03-02");

  // 22:30 UTC is still 23:30 the same day in Lagos.
  assert.equal(lagosToday(new Date("2026-03-01T22:30:00Z")), "2026-03-01");
});

test("lagosToday always looks like YYYY-MM-DD", () => {
  assert.match(lagosToday(), /^\d{4}-\d{2}-\d{2}$/);
});

test("toISODate accepts dates, strings and timestamps", () => {
  assert.equal(toISODate(new Date("2026-12-26T00:00:00Z")), "2026-12-26");
  assert.equal(toISODate("2026-12-26T18:00:00Z"), "2026-12-26");
  assert.equal(toISODate("2026-12-26"), "2026-12-26");
});

test("addDaysISO crosses month and year boundaries", () => {
  assert.equal(addDaysISO("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysISO("2026-03-01", -1), "2026-02-28");
  assert.equal(addDaysISO("2026-12-26", 0), "2026-12-26");
});

test("nightsBetween counts nights, not days", () => {
  assert.equal(nightsBetween("2026-12-26", "2026-12-27"), 1);
  assert.equal(nightsBetween("2026-12-26", "2026-12-29"), 3);
  assert.equal(nightsBetween("2026-12-26", "2026-12-26"), 0);
});

test("expandNights is the half-open interval [checkIn, checkOut)", () => {
  assert.deepEqual(expandNights("2026-12-26", "2026-12-29"), ["2026-12-26", "2026-12-27", "2026-12-28"]);
  assert.deepEqual(expandNights("2026-12-26", "2026-12-27"), ["2026-12-26"]);
  // A zero-night or backwards range has no nights at all, never an error.
  assert.deepEqual(expandNights("2026-12-26", "2026-12-26"), []);
  assert.deepEqual(expandNights("2026-12-29", "2026-12-26"), []);
});
