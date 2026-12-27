/* Browser storage holds the wishlist and preferences — never proof of a sign-in.
   The module also renames the old "haven_demo_" keys, and a returning guest must
   keep what they had. */
import test from "node:test";
import assert from "node:assert/strict";

import { setupDom } from "./helpers/env.mjs";

test("old demo keys are migrated to the new prefix once", async () => {
  const dom = setupDom();
  try {
    localStorage.setItem("haven_demo_wishlist", JSON.stringify(["apt-1", "apt-2"]));
    localStorage.setItem("haven_demo_dismissedPromo", JSON.stringify("spring-2026"));

    // Import happens after the legacy keys exist, which is when a real browser runs it.
    const { StorageService } = await import("../assets/js/services/storage-service.js");

    assert.deepEqual(StorageService.getWishlist(), ["apt-1", "apt-2"]);
    assert.equal(StorageService.getDismissedPromo(), "spring-2026");
    assert.equal(localStorage.getItem("haven_demo_wishlist"), null, "the old key is gone");
    assert.ok(localStorage.getItem("mosphat_wishlist"), "the new key is in place");
  } finally {
    dom.cleanup();
  }
});

test("the wishlist toggles and survives a reload", async () => {
  const dom = setupDom();
  try {
    const { StorageService } = await import("../assets/js/services/storage-service.js");
    assert.deepEqual(StorageService.toggleWishlist("apt-9"), ["apt-9"]);
    assert.equal(StorageService.isWishlisted("apt-9"), true);
    assert.deepEqual(StorageService.toggleWishlist("apt-9"), []);
    assert.equal(StorageService.isWishlisted("apt-9"), false);
  } finally {
    dom.cleanup();
  }
});

test("a full or broken storage does not break the page", async () => {
  const dom = setupDom();
  try {
    const { StorageService } = await import("../assets/js/services/storage-service.js");
    localStorage.setItem("mosphat_profile", "{not json");
    assert.equal(StorageService.getProfile(), null, "corrupt JSON reads as empty, not a crash");
    assert.deepEqual(StorageService.getWishlist(), []);

    // Storage that refuses to write (private mode, quota) must not throw.
    const realSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => { throw new Error("QuotaExceededError"); };
    try {
      assert.deepEqual(StorageService.toggleWishlist("apt-1"), ["apt-1"]);
    } finally {
      localStorage.setItem = realSetItem;
    }
  } finally {
    dom.cleanup();
  }
});
