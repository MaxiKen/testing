/* The three states every data-driven block can be in: loading, failed, loaded.

   Pages used to render straight from whatever data existed when the module ran,
   so a failed request meant an empty section with no explanation. These helpers
   paint a calm skeleton while data is on its way and a plain "try again" panel
   when it does not arrive, wired to a real retry. */
import { escapeHtml } from "../utils/helpers.js";
import { friendlyMessage } from "../utils/net.js";
import { apartmentsReady, refreshApartments } from "../data/apartments.js";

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
  const paintLoading = () => boxes.forEach(box => showLoading(box, loading));

  /* One retry, doing the same request again; a successful retry renders the
     page, a failed one keeps the panel with the new reason. */
  const retry = async () => {
    paintLoading();
    const next = await refreshApartments();
    if (!next.ok) { paintError(next.error); return; }
    render?.();
  };

  function paintError(error) {
    boxes.forEach((box, index) => {
      if (index === 0) {
        showError(box, { title: errorTitle, message: errorMessage || friendlyMessage(error), onRetry: retry });
      } else box.innerHTML = "";
    });
  }

  paintLoading();
  const result = await apartmentsReady;
  if (result.ok) { boxes.forEach(box => box.removeAttribute("aria-busy")); render?.(); return true; }
  paintError(result.error);
  return false;
}
