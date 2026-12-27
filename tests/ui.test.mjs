/* The two pieces of chrome a keyboard user meets most often: the toast stack and
   the confirmation dialog. */
import test from "node:test";
import assert from "node:assert/strict";

import { setupDom } from "./helpers/env.mjs";

const dom = setupDom("<!doctype html><html><body><button id='opener'>Open</button></body></html>");
const { toast } = await import("../assets/js/components/notifications.js");
const { confirmModal } = await import("../assets/js/components/modal.js");

test.after(() => dom.cleanup());

test.beforeEach(() => {
  document.body.querySelectorAll(".toast-root, .modal-backdrop").forEach(el => el.remove());
});

test("toasts share one polite live region", () => {
  toast("Saved to your wishlist.");
  toast("Booking cancelled.");

  const regions = document.querySelectorAll("[role='status'][aria-live='polite']");
  assert.equal(regions.length, 1, "there must be exactly one live region");
  assert.equal(regions[0].children.length, 2);
});

test("the same message twice is one toast, not two", () => {
  toast("Those dates are unavailable.");
  toast("Those dates are unavailable.");
  const root = document.querySelector("#toast-root");
  assert.equal(root.children.length, 1);
  assert.equal(root.children[0].dataset.repeats, "2");
});

test("at most three toasts are visible", () => {
  for (const message of ["One", "Two", "Three", "Four", "Five"]) toast(message);
  const visible = [...document.querySelectorAll("#toast-root .toast")]
    .filter(el => el.dataset.leaving !== "true");
  assert.ok(visible.length <= 3, `expected at most 3, saw ${visible.length}`);
});

test("a toast can be dismissed by clicking it", async () => {
  const el = toast("Copied.");
  el.click();
  assert.equal(el.dataset.leaving, "true");
});

test("an error toast is announced as an alert", () => {
  const el = toast("That did not work.", { type: "error" });
  assert.equal(el.getAttribute("role"), "alert");
  assert.equal(el.dataset.type, "error");
});

test("the confirmation dialog traps focus, closes on Escape and restores focus", async () => {
  const opener = document.getElementById("opener");
  opener.focus();

  const answer = confirmModal({ title: "Cancel booking?", message: "This cannot be undone." });
  const dialog = document.querySelector(".modal-backdrop [role='dialog']");
  assert.ok(dialog, "the dialog is open");
  assert.equal(dialog.getAttribute("aria-modal"), "true");

  /* The page behind it is inert, so Tab cannot escape. */
  assert.equal(opener.inert, true, "the page behind the dialog is inert");

  document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(await answer, false, "Escape answers no");
  assert.equal(document.querySelector(".modal-backdrop"), null, "the dialog is gone");
  assert.equal(document.activeElement, opener, "focus went back to where it was");
  assert.equal(opener.inert, false, "the page is usable again");
});

test("cancel is focused first, so Enter is the safe answer", async () => {
  const pending = confirmModal({ title: "Delete?", message: "Really?" });
  const cancel = document.querySelector("[data-cancel]");
  assert.equal(document.activeElement, cancel);
  cancel.click();
  assert.equal(await pending, false);
});
