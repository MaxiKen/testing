/* Availability comes from the server, and "we could not check" is never reported
   as "free". These tests pin both halves. */
import test from "node:test";
import assert from "node:assert/strict";

import { setupDom, mockFetch } from "./helpers/env.mjs";
import { AvailabilityService } from "../assets/js/services/availability-service.js";

const dom = setupDom();

test.after(() => dom.cleanup());

test.beforeEach(() => AvailabilityService.clearCache());

const json = (body, status = 200) => ({ status, body });

test("load() reads the server's blocked nights", async () => {
  const net = mockFetch(() => json({
    ok: true,
    apartmentId: "apt-1",
    today: "2026-12-26",
    unavailableDates: ["2026-12-27", "2026-12-28"],
  }));

  try {
    const result = await AvailabilityService.load("apt-1");
    assert.equal(result.ok, true);
    assert.deepEqual([...result.unavailable].sort(), ["2026-12-27", "2026-12-28"]);
    assert.equal(net.calls.length, 1);
    assert.match(net.calls[0].url, /\/api\/availability\?apartmentId=apt-1/);
  } finally {
    net.restore();
  }
});

test("a blocked night makes the stay unavailable", async () => {
  const net = mockFetch(() => json({ ok: true, today: "2026-12-26", unavailableDates: ["2026-12-28"] }));
  try {
    const apartment = { id: "apt-1", minStay: 1 };
    await AvailabilityService.load(apartment);

    const clash = AvailabilityService.check(apartment, "2026-12-27", "2026-12-29");
    assert.equal(clash.available, false);
    assert.deepEqual(clash.unavailableDates, ["2026-12-28"]);
    assert.equal(clash.checked, true);

    const clear = AvailabilityService.check(apartment, "2026-12-29", "2026-12-31");
    assert.equal(clear.available, true);
    assert.equal(clear.nights, 2);
  } finally {
    net.restore();
  }
});

test("the answer is cached, and concurrent callers share one request", async () => {
  const net = mockFetch(async () => {
    await new Promise(r => setTimeout(r, 5));
    return json({ ok: true, today: "2026-12-26", unavailableDates: [] });
  });

  try {
    await Promise.all([
      AvailabilityService.load("apt-2"),
      AvailabilityService.load("apt-2"),
      AvailabilityService.load("apt-2"),
    ]);
    assert.equal(net.calls.length, 1, "three callers, one request");

    await AvailabilityService.load("apt-2");
    assert.equal(net.calls.length, 1, "still cached");

    await AvailabilityService.load("apt-2", { force: true });
    assert.equal(net.calls.length, 2, "force refreshes");
  } finally {
    net.restore();
  }
});

test("a failed check is reported as failed, never as free", async () => {
  const net = mockFetch(() => json({ ok: false, error: "boom" }, 500));

  try {
    const result = await AvailabilityService.load("apt-3");
    assert.equal(result.ok, false);
    assert.ok(result.error, "the caller gets the error");
    assert.equal(AvailabilityService.hasFreshData({ id: "apt-3" }), false);

    const check = AvailabilityService.check({ id: "apt-3", minStay: 1 }, "2026-12-27", "2026-12-28");
    assert.equal(check.checked, false, "an unchecked date is not called available");
  } finally {
    net.restore();
  }
});

test("loadMany() asks for several apartments in one request", async () => {
  const net = mockFetch(url => {
    assert.match(url, /apartmentIds=apt-a%2Capt-b/);
    return json({
      ok: true,
      today: "2026-12-26",
      apartments: { "apt-a": ["2026-12-30"], "apt-b": [] },
    });
  });

  try {
    const result = await AvailabilityService.loadMany(["apt-a", "apt-b", "apt-a"]);
    assert.equal(result.ok, true);
    assert.deepEqual(result.loaded.sort(), ["apt-a", "apt-b"]);
    assert.equal(net.calls.length, 1);
    assert.equal(AvailabilityService.isDateAvailable({ id: "apt-a" }, "2026-12-30"), false);
    assert.equal(AvailabilityService.isDateAvailable({ id: "apt-b" }, "2026-12-30"), true);
  } finally {
    net.restore();
  }
});

test("the server's today overrides the visitor's clock", async () => {
  const net = mockFetch(() => json({ ok: true, today: "2030-01-01", unavailableDates: [] }));
  try {
    await AvailabilityService.load("apt-4");
    assert.equal(AvailabilityService.today(), "2030-01-01");
    // 2029 is in the past as far as the server is concerned.
    assert.equal(AvailabilityService.check({ id: "apt-4", minStay: 1 }, "2029-06-01", "2029-06-02").available, false);
  } finally {
    net.restore();
  }
});

test("a stay shorter than the minimum is refused before the server is asked", () => {
  const check = AvailabilityService.check({ id: "apt-5", minStay: 3 }, "2026-12-27", "2026-12-29");
  assert.equal(check.available, false);
  assert.match(check.reason, /Minimum stay is 3/);
});
