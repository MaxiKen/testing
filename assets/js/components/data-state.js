/* The three states every data-driven block can be in: loading, failed, loaded.

   Pages used to render straight from whatever data existed when the module ran,
   so a failed request meant an empty section with no explanation. These helpers
   paint a calm skeleton while data is on its way and a plain "try again" panel
   when it does not arrive, wired to a real retry. */
import { escapeHtml } from "../utils/helpers.js";
import { friendlyMessage } from "../utils/net.js";
import { APARTMENTS, apartmentsReady, refreshApartments, apartmentsCachedAt, onApartmentsChanged } from "../data/apartments.js";
import { describeAge } from "../services/cache-service.js";

export function loadingStateHTML(label = "Loading…") {
  return `<div class="data-state" role="status" aria-live="polite">
    <span class="data-spinner" aria-hidden="true"></span>
    <p>${escapeHtml(label)}</p>
  </div>`;
}

export function errorStateHTML({
  title = "We could not load this",
  message = "",
  retryLabel = "Try again",
  retry = true,
} = {}) {
  const id = `data-error-${Math.random().toString(36).slice(2, 8)}`;
  return `<div class="data-state data-state-error" role="alert" aria-describedby="${id}">
    <h3>${escapeHtml(title)}</h3>
    <p id="${id}">${escapeHtml(message || "Please check your connection and try again.")}</p>
    ${retry ? `<button class="btn btn-primary" type="button" data-retry>${escapeHtml(retryLabel)}</button>` : ""}
    <p class="data-state-hint small">Still stuck? <a class="text-link" href="/pages/contact.html">Message us</a> and we will help.</p>
  </div>`;
}

/* A quiet bar for "this is saved content, the live refresh did not arrive". Not
   an error: there is something true on screen. One line, one retry, dismissible
   by simply succeeding later. */
export function showStaleNotice(target, { message = "", onRetry } = {}) {
  if (!target) return;
  const existing = target.querySelector("[data-stale-note]");
  if (existing) existing.remove();
  const note = document.createElement("div");
  note.className = "data-note";
  note.setAttribute("data-stale-note", "");
  note.setAttribute("role", "status");
  note.innerHTML = `<span>${escapeHtml(message || "Showing saved listings — the live update did not arrive.")}</span>
    ${onRetry ? `<button class="btn btn-outline btn-sm" type="button" data-retry-fresh>Refresh</button>` : ""}`;
  target.before(note);
  const button = note.querySelector("[data-retry-fresh]");
  if (button && onRetry) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Refreshing…";
      try {
        const result = await onRetry();
        if (result?.ok) note.remove();
        else button.textContent = "Still trying…";
      } finally {
        button.disabled = false;
        if (button.textContent !== "Still trying…") button.textContent = "Refresh";
      }
    });
  }
}

export function showLoading(target, label) {
  if (target) {
    target.setAttribute("aria-busy", "true");
    target.innerHTML = loadingStateHTML(label);
  }
}

/* Paints the failure and wires `onRetry` (if given) to the button. */
export function showError(target, { title, message, retryLabel, onRetry } = {}) {
  if (!target) return;
  target.removeAttribute("aria-busy");
  target.innerHTML = errorStateHTML({ title, message, retryLabel, retry: Boolean(onRetry) });
  const button = target.querySelector("[data-retry]");
  if (button && onRetry) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Trying…";
      try { await onRetry(); }
      finally { button.disabled = false; }
    });
  }
}

/* ------------------------------------------------------------------
   Gate a page on the one shared apartment request.

   Usage: the page's rendering code goes into `render`, and this paints a
   spinner, waits for /api/apartments (bounded), then either renders or shows
   "could not load — try again" with a retry that really re-runs the request.
   `render` is only ever called with data in hand, so it keeps its old,
   synchronous body.
   ------------------------------------------------------------------ */
export async function gateApartmentsPage({
  targets = [],
  loading = "Loading apartments…",
  errorTitle = "We could not load the apartments",
  errorMessage,
  render,
} = {}) {
  const boxes = (Array.isArray(targets) ? targets : [targets]).filter(Boolean);
  const clearBusy = () => boxes.forEach(box => box.removeAttribute("aria-busy"));
  const paintLoading = () => boxes.forEach(box => showLoading(box, loading));

  /* Something real to show? With cache-first loading this is normally the list
     saved on this device, so the page paints instead of spinning. */
  const hasData = () => APARTMENTS.length > 0;

  const hideNotice = () => document.querySelector("[data-stale-note]")?.remove();

  const retry = async () => {
    if (!hasData()) paintLoading();
    const next = await refreshApartments();
    if (next.ok) { render?.(); clearBusy(); hideNotice(); return true; }
    if (next.stale) { render?.(); clearBusy(); paintStale(next); return true; }
    paintError(next.error);
    return false;
  };

  function paintStale(result) {
    const cachedAt = result?.cachedAt || apartmentsCachedAt();
    const when = cachedAt ? describeAge(Date.now() - cachedAt) : "";
    showStaleNotice(boxes[0], {
      message: when
        ? `Showing the apartments saved on this device ${when}. We could not reach the server just now.`
        : "Showing the apartments saved on this device. We could not reach the server just now.",
      onRetry: retry,
    });
  }

  function paintError(error) {
    hideNotice();
    boxes.forEach((box, index) => {
      if (index === 0) {
        showError(box, { title: errorTitle, message: errorMessage || friendlyMessage(error), onRetry: retry });
      } else box.innerHTML = "";
    });
  }

  /* Repaint when a background refresh lands, so cache-first never means "stuck
     on yesterday's prices". */
  const off = onApartmentsChanged(() => { render?.(); clearBusy(); });
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", off, { once: true });
  }

  if (hasData()) { clearBusy(); render?.(); }
  else paintLoading();

  let settled = false;
  /* A slow connection should never look like a frozen page: after five seconds
     the spinner says so and offers the retry, without waiting for the deadline. */
  const slowTimer = setTimeout(() => {
    if (settled || hasData()) return;
    boxes.forEach(box => {
      const label = box.querySelector(".data-state p");
      if (label) label.textContent = "Still trying — the connection is slow.";
    });
    if (boxes[0] && !boxes[0].querySelector("[data-slow-retry]")) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-outline btn-sm";
      button.setAttribute("data-slow-retry", "");
      button.textContent = "Try again now";
      button.addEventListener("click", () => retry());
      boxes[0].append(button);
    }
  }, 5000);

  const result = await apartmentsReady;
  settled = true;
  clearTimeout(slowTimer);

  if (result.ok) { render?.(); clearBusy(); hideNotice(); return true; }

  /* Cached content is a success the guest can use: keep it and say so, plainly,
     rather than replacing real apartments with an error panel. */
  if (result.stale || hasData()) { render?.(); clearBusy(); paintStale(result); return true; }

  paintError(result.error);
  return false;
}
