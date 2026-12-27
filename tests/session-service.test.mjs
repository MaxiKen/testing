/* Who is signed in comes from the server (/api/me), and a browser flag can never
   make the site believe in an account that no longer exists. */
import test from "node:test";
import assert from "node:assert/strict";

import { setupDom, mockFetch } from "./helpers/env.mjs";

const dom = setupDom();
const { SessionService } = await import("../assets/js/services/session-service.js");
const { StorageService } = await import("../assets/js/services/storage-service.js");

test.after(() => dom.cleanup());

test.beforeEach(() => {
  globalThis.localStorage.clear();
  SessionService.clear();
});

test("a signed-in guest is recognised from the server", async () => {
  const net = mockFetch(() => ({
    status: 200,
    body: { ok: true, user: { id: "u1", email: "guest@example.com", name: "Ada Obi", role: "guest" } },
  }));

  try {
    const state = await SessionService.refresh();
    assert.equal(state.loaded, true);
    assert.equal(SessionService.isSignedIn(), true);
    assert.equal(SessionService.displayName(), "Ada");
    assert.equal(SessionService.isAdmin(), false);
    // The name is cached, so the next first paint does not say "Log in".
    assert.equal(StorageService.getProfile().firstName, "Ada");
  } finally {
    net.restore();
  }
});

test("an admin is recognised as an admin", async () => {
  const net = mockFetch(() => ({
    status: 200,
    body: { ok: true, user: { id: "u2", email: "owner@example.com", name: "Owner", role: "admin" } },
  }));
  try {
    await SessionService.refresh();
    assert.equal(SessionService.isAdmin(), true);
  } finally {
    net.restore();
  }
});

test("401 means nobody is signed in, and the old browser flag is cleared", async () => {
  StorageService.setLoggedIn(true);
  StorageService.saveProfile({ firstName: "Ghost", email: "ghost@example.com" });

  const net = mockFetch(() => ({ status: 401, body: { error: "unauthorized" } }));
  try {
    const state = await SessionService.refresh();
    assert.equal(state.user, null);
    assert.equal(SessionService.isSignedIn(), false);
    assert.equal(StorageService.isLoggedIn(), false, "the stale flag must not survive");
    assert.equal(StorageService.getProfile(), null);
  } finally {
    net.restore();
  }
});

test("a failed check leaves the cached hint in place instead of signing anyone out", async () => {
  StorageService.setLoggedIn(true);
  StorageService.saveProfile({ firstName: "Ada", email: "ada@example.com" });

  const net = mockFetch(() => ({ status: 500, body: { error: "boom" } }));
  try {
    const state = await SessionService.refresh();
    assert.equal(state.user, null);
    assert.ok(state.error, "the failure is reported");
    assert.equal(StorageService.isLoggedIn(), true, "a server hiccup is not a sign-out");
  } finally {
    net.restore();
  }
});

test("subscribers are told every time the answer changes", async () => {
  const seen = [];
  const off = SessionService.onChange(state => seen.push(Boolean(state.user)));

  const net = mockFetch(() => ({ status: 200, body: { ok: true, user: { id: "u3", name: "Ngozi" } } }));
  try {
    await SessionService.refresh();
    SessionService.clear();
    assert.deepEqual(seen, [false, true, false]);
  } finally {
    net.restore();
    off();
  }
});

test("a session answer is reused for a minute instead of on every page", async () => {
  const net = mockFetch(() => ({ status: 200, body: { ok: true, user: { id: "u5", name: "Bisi" } } }));
  try {
    await SessionService.refresh();
    assert.equal(net.calls.length, 1);

    await SessionService.refresh();
    assert.equal(net.calls.length, 1, "the second page load uses the cached answer");

    await SessionService.refresh({ force: true });
    assert.equal(net.calls.length, 2, "force still asks the server");

    SessionService.clear();
    await SessionService.refresh();
    assert.equal(net.calls.length, 3, "signing out drops the cache");
  } finally {
    net.restore();
  }
});

test("clear() signs the browser out immediately", () => {
  SessionService.setUser({ id: "u4", email: "x@example.com", name: "Tunde" });
  assert.equal(SessionService.isSignedIn(), true);
  SessionService.clear();
  assert.equal(SessionService.isSignedIn(), false);
  assert.equal(StorageService.isLoggedIn(), false);
});
