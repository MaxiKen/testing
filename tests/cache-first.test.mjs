/* Two things that decide whether the site feels fast on a bad connection:

   1. what the page shows before the network answers (the device cache), and
   2. how many round trips and retries a request costs on the server.

   Both are easy to get subtly wrong and impossible to notice in a unit test
   unless they are tested on purpose, so they are tested here.
*/
import test from "node:test";
import assert from "node:assert/strict";

import { readCache, writeCache, clearCache, describeAge } from "../assets/js/services/cache-service.js";
import {
  ensureOnce,
  isMissingTable,
  isTransient,
  query,
  queryWithSchema,
  resetSchemaCache,
  withTimeout,
} from "../netlify/functions/_lib/db.mjs";
import { setupDom, mockFetch } from "./helpers/env.mjs";

/* ---------- the device cache ---------- */

function withStorage() {
  const env = setupDom();
  return env;
}

test("what was saved is read back, with its age", () => {
  const env = withStorage();
  try {
    assert.equal(readCache("apartments"), null, "nothing saved yet");
    assert.equal(writeCache("apartments", [{ id: "a1" }]), true);

    const found = readCache("apartments");
    assert.deepEqual(found.data, [{ id: "a1" }]);
    assert.ok(found.age < 2000);
    assert.equal(found.stale, false, "just-written data is not stale");
  } finally {
    env.cleanup();
  }
});

test("an entry older than the limit is not used", () => {
  const env = withStorage();
  try {
    writeCache("apartments", [{ id: "a1" }]);
    assert.equal(readCache("apartments", { maxAge: -1 }), null);
  } finally {
    env.cleanup();
  }
});

test("corrupt or foreign data is ignored, never thrown", () => {
  const env = withStorage();
  try {
    localStorage.setItem("mosphat_cache:1:apartments", "{not json");
    assert.equal(readCache("apartments"), null);

    localStorage.setItem("mosphat_cache:1:reviews", JSON.stringify({ at: Date.now() }));
    assert.equal(readCache("reviews"), null, "no data field");

    /* A different schema version must not be read as this one. */
    localStorage.setItem("mosphat_cache:2:apartments", JSON.stringify({ at: Date.now(), data: ["old"] }));
    assert.equal(readCache("apartments"), null);

    /* Somebody else's keys are never touched. */
    localStorage.setItem("other-app", "keep me");
    clearCache();
    assert.equal(localStorage.getItem("other-app"), "keep me");
    assert.equal(readCache("apartments"), null);
  } finally {
    env.cleanup();
  }
});

test("a full storage quota is a quiet failure, not a broken page", () => {
  const env = withStorage();
  const original = globalThis.localStorage;
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: {
        getItem: () => null,
        removeItem: () => {},
        setItem: () => { throw new Error("QuotaExceededError"); },
      },
    });
    assert.equal(writeCache("apartments", [{ id: "a1" }]), false, "reports failure");
    /* …and nothing is thrown to the caller. */
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: original });
    env.cleanup();
  }
});

test("an enormous payload is refused instead of eating the quota", () => {
  const env = withStorage();
  try {
    const big = "x".repeat(500 * 1024);
    assert.equal(writeCache("apartments", [{ description: big }]), false);
  } finally {
    env.cleanup();
  }
});

test("ages are described in words a guest would use", () => {
  assert.equal(describeAge(20 * 1000), "just now");
  assert.equal(describeAge(60 * 1000), "1 minute ago");
  assert.equal(describeAge(5 * 60 * 1000), "5 minutes ago");
  assert.equal(describeAge(2 * 60 * 60 * 1000), "2 hours ago");
  assert.equal(describeAge(26 * 60 * 60 * 1000), "yesterday");
  assert.equal(describeAge(4 * 24 * 60 * 60 * 1000), "4 days ago");
});

/* ---------- the database habits ---------- */

test("schema setup runs once per instance, not once per request", async () => {
  resetSchemaCache();
  let runs = 0;
  const setup = () => { runs += 1; return Promise.resolve(); };

  await Promise.all([ensureOnce("t", setup), ensureOnce("t", setup), ensureOnce("t", setup)]);
  await ensureOnce("t", setup);
  assert.equal(runs, 1, "four callers, one CREATE TABLE");
});

test("a failed setup is retried by the next request instead of failing forever", async () => {
  resetSchemaCache();
  let attempts = 0;
  const flaky = () => {
    attempts += 1;
    return attempts === 1 ? Promise.reject(new Error("boom")) : Promise.resolve("ok");
  };

  await assert.rejects(ensureOnce("flaky", flaky));
  assert.equal(await ensureOnce("flaky", flaky), "ok");
  assert.equal(attempts, 2);
});

test("a missing table is recognised, a broken query is not", () => {
  assert.equal(isMissingTable(Object.assign(new Error("nope"), { code: "42P01" })), true);
  assert.equal(isMissingTable(new Error('relation "activity_log" does not exist')), true);
  assert.equal(isMissingTable(new Error("syntax error at or near FROM")), false);
  assert.equal(isMissingTable(null), false);
});

test("only connection trouble counts as transient", () => {
  assert.equal(isTransient(new Error("fetch failed")), true);
  assert.equal(isTransient(Object.assign(new Error("x"), { code: "ECONNRESET" })), true);
  assert.equal(isTransient(new Error('duplicate key value violates unique constraint')), false);
});

test("a read is retried once; a write never is", async () => {
  let attempts = 0;
  const sql = {
    query: async () => {
      attempts += 1;
      throw new Error("fetch failed");
    },
  };

  await assert.rejects(query(sql, "SELECT 1", []));
  assert.equal(attempts, 2, "one retry for a read");

  attempts = 0;
  await assert.rejects(query(sql, "INSERT ...", [], { retries: 0 }));
  assert.equal(attempts, 1, "a write is never repeated");
});

test("a read that finds no table creates it and tries again", async () => {
  let calls = 0;
  let created = 0;
  const sql = {
    query: async () => {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error('relation "activity_log" does not exist'), { code: "42P01" });
      return [{ ok: 1 }];
    },
  };

  const rows = await queryWithSchema(sql, "SELECT 1", [], async () => { created += 1; });
  assert.deepEqual(rows, [{ ok: 1 }]);
  assert.equal(created, 1);
  assert.equal(calls, 2);
});

test("a deadline always ends, even when the promise behind it never does", async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 30, "test"), /timed out/);
  assert.equal(await withTimeout(Promise.resolve("done"), 50), "done");
});

/* ---------- cache-first apartments ---------- */

test("the last saved list is on the page before the request is made", async () => {
  const env = setupDom("<!doctype html><html><body></body></html>", "https://mosphatluxuryapartment.com/");
  /* A saved list from yesterday… */
  localStorage.setItem("mosphat_cache:1:apartments", JSON.stringify({
    at: Date.now() - 24 * 60 * 60 * 1000,
    data: [{ id: "a1", title: "Executive Suite", location: "Mabushi", price_per_night: 85000, data: { slug: "executive-suite", images: [] } }],
  }));
  /* …and a server that never answers. */
  const fetchMock = mockFetch(() => ({ status: 502, body: {} }));

  try {
    const mod = await import(`../assets/js/data/apartments.js?cache-first=${Date.now()}`);
    assert.equal(mod.APARTMENTS.length, 1, "the saved apartment is available synchronously");
    assert.equal(mod.APARTMENTS[0].name, "Executive Suite");
    assert.ok(mod.apartmentsCachedAt() > 0, "the page can say how old it is");

    const result = await mod.apartmentsReady;
    assert.equal(result.ok, false, "the refresh failed…");
    assert.equal(result.stale, true, "…but what is on screen is still real");
    assert.equal(mod.APARTMENTS.length, 1, "the saved list is kept, not replaced by an error");
  } finally {
    fetchMock.restore();
    env.cleanup();
  }
});

test("a successful refresh replaces the saved list and saves the new one", async () => {
  const env = setupDom("<!doctype html><html><body></body></html>", "https://mosphatluxuryapartment.com/");
  const fetchMock = mockFetch(() => ({
    status: 200,
    body: { ok: true, apartments: [{ id: "a2", title: "Garden Flat", location: "Wuse", price_per_night: 60000, data: { images: [] } }] },
  }));

  try {
    const mod = await import(`../assets/js/data/apartments.js?fresh=${Date.now()}`);
    const result = await mod.apartmentsReady;
    assert.equal(result.ok, true);
    assert.equal(mod.APARTMENTS[0].name, "Garden Flat");
    assert.equal(mod.apartmentsCachedAt(), 0, "served from the network, not the cache");

    const saved = JSON.parse(localStorage.getItem("mosphat_cache:1:apartments"));
    assert.equal(saved.data[0].title, "Garden Flat", "the new answer is saved for next time");
  } finally {
    fetchMock.restore();
    env.cleanup();
  }
});
