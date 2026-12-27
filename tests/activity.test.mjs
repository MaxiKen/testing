/* The activity log: the table the owner reads to answer "who logged in, what did
   they search, which apartment did they look at, who paid?"

   Three things must hold, because each has a failure that is invisible until it
   matters:

   1. only known event types are stored (no typo can invent a new category);
   2. a log write can never break the thing it logs;
   3. the log is readable only by an administrator, and logging never slows the
      page or names a user the browser merely claimed to be.
*/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  TYPES,
  TYPE_KEYS,
  DETAIL_MAX,
  cleanText,
  normaliseEvent,
  toActivityRow,
  recordActivity,
} from "../netlify/functions/_lib/activity.mjs";
import handler from "../netlify/functions/activity.mjs";
import { fakeRequest, mockFetch, setupDom } from "./helpers/env.mjs";

/* A stand-in for the neon `sql` tagged template: records every statement so a
   test can see whether the database was touched at all. */
function sqlSpy({ fail = false } = {}) {
  const calls = [];
  const sql = async (strings, ...values) => {
    calls.push({ text: strings.join("?"), values });
    if (fail) throw new Error("database is down");
    return [];
  };
  return { sql, calls };
}

const ALL_TYPES = ["login", "logout", "signup", "view", "search", "booking", "payment", "cancel", "newsletter", "enquiry"];

test("every event type has a human label, and only these are stored", () => {
  assert.deepEqual(TYPE_KEYS, ALL_TYPES);
  for (const key of TYPE_KEYS) {
    assert.equal(typeof TYPES[key], "string");
    assert.ok(TYPES[key].trim().length > 0, `${key} needs a label`);
  }
});

test("an unknown activity type is refused", () => {
  assert.equal(normaliseEvent({ type: "hack", detail: "…" }), null);
  assert.equal(normaliseEvent({}), null);
  assert.equal(normaliseEvent({ type: "  " }), null);
  /* Case and padding are forgiven — a page sending "Payment " is still a payment. */
  assert.equal(normaliseEvent({ type: "  Payment " }).type, "payment");
});

test("detail is trimmed and collapsed so the column stays a column", () => {
  const event = normaliseEvent({ type: "search", detail: "  Searched   “2 bedroom\n mabushi”  " });
  assert.equal(event.detail, "Searched “2 bedroom mabushi”");
});

test("a very long detail is cut to length without breaking a character", () => {
  const long = "a".repeat(DETAIL_MAX) + "😀".repeat(10);
  const event = normaliseEvent({ type: "enquiry", detail: long });
  assert.equal(event.detail.length, DETAIL_MAX);
  assert.ok(!/[\uD800-\uDBFF]$/.test(event.detail), "must not end mid-character");

  /* Emoji right at the cut: the pair is dropped, not half written. */
  const emoji = normaliseEvent({ type: "enquiry", detail: "a".repeat(DETAIL_MAX - 1) + "😀" });
  assert.ok(!/[\uD800-\uDBFF]$/.test(emoji.detail));
});

test("emails are lowercased and anything that is not an object is dropped", () => {
  const event = normaliseEvent({ type: "newsletter", actorEmail: " Guest@Example.COM ", meta: "not an object" });
  assert.equal(event.actorEmail, "guest@example.com");
  assert.deepEqual(event.meta, {});
  assert.equal(normaliseEvent({ type: "login" }).actorEmail, null);
});

test("cleanText leaves ordinary text alone", () => {
  assert.equal(cleanText("  Paid NGN   50,000 "), "Paid NGN 50,000");
  assert.equal(cleanText(null), "");
});

test("a stored row comes back in the shape the admin table expects", () => {
  const row = toActivityRow({
    id: "abc",
    created_at: "2026-12-26T09:15:00.000Z",
    type: "payment",
    detail: "Paid NGN 50,000",
    path: "/pages/apartment.html?slug=executive-suite",
    actor_id: "u1",
    actor_email: "guest@example.com",
    actor_name: "Ada",
    meta: { apartmentId: "a1" },
  });
  assert.equal(row.createdAt, "2026-12-26T09:15:00.000Z");
  assert.equal(row.typeLabel, "Payment");
  assert.deepEqual(row.actor, { id: "u1", email: "guest@example.com", name: "Ada" });
  assert.deepEqual(row.meta, { apartmentId: "a1" });
  /* An empty actor is an empty actor, never a crash. */
  const anonymous = toActivityRow({ id: "x", type: "view" });
  assert.deepEqual(anonymous.actor, { id: null, email: "", name: "" });
  assert.equal(anonymous.detail, "");
});

test("a log write that cannot reach the database does not throw", async () => {
  const spy = sqlSpy({ fail: true });
  const stored = await recordActivity(spy.sql, { type: "view", detail: "Viewed Executive Suite" });
  assert.equal(stored, false, "the caller is told it failed, but nothing is thrown");
});

test("an unknown type is never written to the database", async () => {
  const spy = sqlSpy();
  assert.equal(await recordActivity(spy.sql, { type: "not-a-type" }), false);
  assert.equal(spy.calls.length, 0);
});

test("a valid event is written once, with its detail", async () => {
  const spy = sqlSpy();
  assert.equal(await recordActivity(spy.sql, { type: "payment", detail: "Paid NGN 50,000 · MS-1234" }), true);
  const insert = spy.calls.find(call => call.text.includes("INSERT INTO activity_log"));
  assert.ok(insert, "expected an insert");
  assert.ok(insert.values.includes("payment"));
  assert.ok(insert.values.includes("Paid NGN 50,000 · MS-1234"));
});

/* ---------- the endpoint ---------- */

test("reading the log without a session is refused before the database is touched", async () => {
  const previous = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const get = await handler(fakeRequest("https://mosphatluxuryapartment.com/api/activity"));
    assert.equal(get.status, 401);

    const del = await handler(
      fakeRequest("https://mosphatluxuryapartment.com/api/activity?before=2026-01-01", { method: "DELETE" })
    );
    assert.equal(del.status, 401);

    /* An unsupported method is a 405, not a database error. */
    const put = await handler(
      fakeRequest("https://mosphatluxuryapartment.com/api/activity", { method: "PUT" })
    );
    assert.equal(put.status, 405);
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});

test("an event posted from another site is refused", async () => {
  const res = await handler(
    fakeRequest("https://mosphatluxuryapartment.com/api/activity", {
      method: "POST",
      headers: { origin: "https://evil.example", "content-type": "text/plain" },
      body: { type: "login" },
    })
  );
  assert.equal(res.status, 403);
});

/* ---------- the browser side ---------- */

test("the page reports what happened, and the server decides who did it", async () => {
  const env = setupDom("<!doctype html><html><body></body></html>", "https://mosphatluxuryapartment.com/pages/apartment.html?slug=executive-suite");
  const fetchMock = mockFetch(() => ({ status: 201, body: { ok: true } }));
  try {
    const { ActivityService } = await import("../assets/js/services/activity-service.js");

    ActivityService.view({ id: "a1", slug: "executive-suite", name: "Executive Suite", pricePerNight: 85000 });
    await new Promise(resolve => setTimeout(resolve, 0));

    assert.equal(fetchMock.calls.length, 1);
    const [call] = fetchMock.calls;
    assert.match(call.url, /\/api\/activity$/);
    assert.equal(call.options.method, "POST");
    assert.equal(call.options.keepalive, true);
    const body = JSON.parse(call.options.body);
    assert.equal(body.type, "view");
    assert.equal(body.detail, "Viewed Executive Suite");
    assert.equal(body.path, "/pages/apartment.html?slug=executive-suite");
    /* The browser never claims to be a user. */
    assert.equal(body.actorEmail, undefined);
    assert.equal(body.actorName, undefined);

    /* The same event twice in a row is one row, not two. */
    ActivityService.view({ id: "a1", slug: "executive-suite", name: "Executive Suite", pricePerNight: 85000 });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(fetchMock.calls.length, 1, "a re-render must not duplicate the view");

    /* A search records the words and the filters that were on. */
    ActivityService.search("2 bedroom", { guests: 2, area: "" });
    const search = JSON.parse(fetchMock.calls.at(-1).options.body);
    assert.equal(search.type, "search");
    assert.equal(search.detail, "Searched “2 bedroom” · guests=2");

    ActivityService.search("", { type: "duplex" });
    const filtered = JSON.parse(fetchMock.calls.at(-1).options.body);
    assert.equal(filtered.detail, "Filtered · type=duplex");
  } finally {
    fetchMock.restore();
    env.cleanup();
  }
});

test("the admin panel's own browsing is not logged", async () => {
  const env = setupDom("<!doctype html><html><body></body></html>", "https://mosphatluxuryapartment.com/pages/admin.html");
  const fetchMock = mockFetch(() => ({ status: 201, body: { ok: true } }));
  try {
    const { ActivityService } = await import("../assets/js/services/activity-service.js?admin");
    ActivityService.view({ name: "Executive Suite" });
    ActivityService.search("anything");
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(fetchMock.calls.length, 0);
  } finally {
    fetchMock.restore();
    env.cleanup();
  }
});

/* ---------- the panel markup ---------- */

test("the admin page has an Activity Log tab with the four requested columns", () => {
  const html = readFileSync(new URL("../pages/admin.html", import.meta.url), "utf8");
  assert.match(html, /data-tab="logs"/);
  assert.match(html, /data-panel="logs"/);
  for (const id of ["log-search", "log-type-filter", "log-from", "log-to", "log-export-btn", "log-summary", "logs-table-wrap", "logs-pager"]) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }

  const script = readFileSync(new URL("../assets/js/pages/admin.js", import.meta.url), "utf8");
  const header = script.slice(script.indexOf('<thead><tr><th>Date'), script.indexOf("</thead>", script.indexOf('<thead><tr><th>Date')));
  for (const column of ["Date &amp; time", "User", "Activity type", "Activity or interest"]) {
    assert.ok(header.includes(column), `missing column: ${column}`);
  }
});
