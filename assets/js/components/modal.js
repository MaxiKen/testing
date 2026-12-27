/* A confirmation dialog that a keyboard or screen-reader user can actually use.

   Before: the dialog appeared, focus jumped to "Confirm", Escape did nothing, Tab
   walked straight out into the page behind it, and closing it dropped focus on
   <body>. Now it:
     - moves focus into the dialog and remembers where it came from,
     - keeps Tab/Shift+Tab inside it,
     - closes on Escape (answer: no) and on a click outside,
     - puts focus back where it was,
     - and makes the page behind it inert while it is open. */
import { escapeHtml } from "../utils/helpers.js";

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function confirmModal({ title, message, confirmText = "Confirm", cancelText = "Cancel" }) {
  return new Promise(resolve => {
    const opener = document.activeElement;
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h3 id="modal-title">${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-outline" data-cancel>${escapeHtml(cancelText)}</button>
        <button class="btn btn-primary" data-confirm>${escapeHtml(confirmText)}</button>
      </div></div>`;

    /* Everything except the dialog is made inert, so neither Tab nor a screen
       reader's swipe can wander into the page underneath. */
    const previouslyFocusable = [];
    for (const child of document.body.children) {
      if (child === backdrop) continue;
      if (child.inert === true) continue;
      child.inert = true;
      previouslyFocusable.push(child);
    }

    document.body.append(backdrop);

    const dialog = backdrop.querySelector(".modal");
    const confirmButton = backdrop.querySelector("[data-confirm]");
    const cancelButton = backdrop.querySelector("[data-cancel]");

    function close(answer) {
      document.removeEventListener("keydown", onKeydown, true);
      backdrop.remove();
      previouslyFocusable.forEach(child => { child.inert = false; });
      if (opener && typeof opener.focus === "function") opener.focus();
      resolve(answer);
    }

    function onKeydown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        close(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter(el => !el.disabled && el.offsetParent !== null || el === document.activeElement);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeydown, true);
    confirmButton.onclick = () => close(true);
    cancelButton.onclick = () => close(false);
    backdrop.addEventListener("click", event => { if (event.target === backdrop) close(false); });

    /* Focus the safe choice, not the destructive one. */
    (cancelButton || confirmButton).focus();
  });
}
