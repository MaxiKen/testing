import { escapeHtml } from "../utils/helpers.js";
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
    const previousFocus = document.activeElement;
    const onKey = e => {
      if (e.key === "Escape") { e.preventDefault(); close(false); }
      if (e.key !== "Tab") return;
      const items = [...backdrop.querySelectorAll("button")];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const close = v => {
      backdrop.remove();
      document.removeEventListener("keydown", onKey);
      try { previousFocus?.focus?.(); } catch {}
      resolve(v);
    };
    backdrop.querySelector("[data-confirm]").onclick = () => close(true);
    backdrop.querySelector("[data-cancel]").onclick = () => close(false);
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(false); });
    document.addEventListener("keydown", onKey);
    backdrop.querySelector("[data-cancel]").focus();
  });
}
