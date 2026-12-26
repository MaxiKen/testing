import { escapeHtml } from "../utils/helpers.js";
import { trapFocus } from "../utils/a11y.js";
export function confirmModal({ title, message, confirmText = "Confirm", cancelText = "Cancel" }) {
  return new Promise(resolve => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-outline" data-cancel>${escapeHtml(cancelText)}</button>
        <button class="btn btn-primary" data-confirm>${escapeHtml(confirmText)}</button>
      </div></div>`;
    document.body.append(backdrop);
    const dialog = backdrop.querySelector(".modal");
    let release = () => {};
    const close = v => { release(); backdrop.remove(); resolve(v); };
    backdrop.querySelector("[data-confirm]").onclick = () => close(true);
    backdrop.querySelector("[data-cancel]").onclick = () => close(false);
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(false); });
    release = trapFocus(dialog, {
      initial: backdrop.querySelector("[data-confirm]"),
      onEscape: () => close(false),
    });
  });
}
