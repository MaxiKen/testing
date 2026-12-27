/* Toasts: short messages that tell the guest what just happened.

   Three things this got wrong before:

   1. Every toast was its own live region. A screen reader announced each one as
      a new thing, and two toasts at once fought each other. There is now one
      permanent polite region, created once, and messages are appended to it.
   2. Messages stacked without limit. A failed request that retried three times
      buried the page in identical boxes. Identical messages are now folded into
      the one already on screen, and at most three are visible.
   3. A toast could not be dismissed. Clicking (or pressing Escape on) one now
      closes it.

   Usage stays `toast("Saved")`, with optional `toast(message, { type: "error",
   timeout: 6000 })`. */
import { qs } from "../utils/helpers.js";

const MAX_VISIBLE = 3;
const DEFAULT_TIMEOUT = 3600;
const seen = new Map();

function region() {
  let root = qs("#toast-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "toast-root";
    root.className = "toast-root";
    /* One polite region for the whole page: it is in the DOM from the first
       toast until the last, so an announcement is never lost. */
    root.setAttribute("role", "status");
    root.setAttribute("aria-live", "polite");
    root.setAttribute("aria-atomic", "false");
    document.body.append(root);
  }
  return root;
}

function dismiss(el) {
  if (!el || el.dataset.leaving === "true") return;
  el.dataset.leaving = "true";
  el.classList.add("toast-leaving");
  const message = el.dataset.message || "";
  if (message) seen.delete(message);
  const remove = () => el.remove();
  el.addEventListener("transitionend", remove, { once: true });
  /* No transition (reduced motion, or no CSS): remove anyway. */
  setTimeout(remove, 250);
}

export function toast(message, { type = "info", timeout = DEFAULT_TIMEOUT } = {}) {
  const text = String(message ?? "").trim();
  if (!text || typeof document === "undefined") return null;

  const root = region();

  /* The same message twice in a row is one message, not a stack. */
  const existing = seen.get(text);
  if (existing && existing.isConnected) {
    existing.dataset.repeats = String(Number(existing.dataset.repeats || "1") + 1);
    clearTimeout(Number(existing.dataset.timer || 0));
    const timer = setTimeout(() => dismiss(existing), timeout);
    existing.dataset.timer = String(timer);
    return existing;
  }

  const el = document.createElement("div");
  el.className = "toast";
  el.dataset.type = type;
  el.dataset.message = text;
  el.dataset.repeats = "1";
  el.textContent = text;
  el.tabIndex = 0;
  el.setAttribute("role", type === "error" ? "alert" : "status");

  const close = () => dismiss(el);
  el.addEventListener("click", close);
  el.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " " || event.key === "Escape") {
      event.preventDefault();
      close();
    }
  });

  root.append(el);
  seen.set(text, el);

  const visible = [...root.children].filter(child => child.dataset.leaving !== "true");
  if (visible.length > MAX_VISIBLE) visible.slice(0, visible.length - MAX_VISIBLE).forEach(dismiss);

  if (timeout > 0) {
    el.dataset.timer = String(setTimeout(close, timeout));
  }
  return el;
}
