/* Small keyboard/assistive-tech helpers shared by the dialogs on the site. */

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled])", "select:not([disabled])",
  "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])",
].join(",");

/* checkVisibility() is the honest test (it follows display/visibility) but older
   engines lack it, so fall back to "assume visible" rather than to offsetParent —
   offsetParent is null for anything inside a position:fixed dialog. */
const visible = el => (typeof el.checkVisibility === "function" ? el.checkVisibility({ visibilityProperty: true }) : true);

export function focusables(root) {
  if (!root) return [];
  return [...root.querySelectorAll(FOCUSABLE)].filter(el => !el.disabled && !el.closest("[hidden]") && visible(el));
}

/* Keeps Tab inside a dialog and returns focus where it came from when it closes.
   Returns a release() function the caller must run when the dialog is removed. */
export function trapFocus(container, { onEscape, initial } = {}) {
  const previous = document.activeElement;
  const focusFirst = () => {
    const target = initial || focusables(container)[0] || container;
    try { target.focus({ preventScroll: true }); } catch { target.focus?.(); }
  };

  const onKey = e => {
    if (e.key === "Escape" && onEscape) { e.preventDefault(); onEscape(); return; }
    if (e.key !== "Tab") return;
    const items = focusables(container);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !container.contains(active))) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (active === last || !container.contains(active))) {
      e.preventDefault(); first.focus();
    }
  };

  if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
  document.addEventListener("keydown", onKey, true);
  focusFirst();

  return function release() {
    document.removeEventListener("keydown", onKey, true);
    try { previous?.focus?.({ preventScroll: true }); } catch { previous?.focus?.(); }
  };
}
