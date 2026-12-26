import { CONFIG } from "../config.js";
import { escapeHtml } from "../utils/helpers.js";
const icons = {
  chat: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.4A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/></svg>`,
  whatsapp: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12.1 0C5.5 0 .2 5.3.2 11.9c0 2.1.5 4.1 1.6 5.9L0 24l6.4-1.7a11.9 11.9 0 0 0 5.7 1.5h.1c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.6-8.4ZM12.1 21.8a9.9 9.9 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4a9.9 9.9 0 1 1 8.3 4.6Zm5.4-7.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1a8.1 8.1 0 0 1-4-3.5c-.3-.5.3-.5.8-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.3 5.2 4.6.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.2-.6-.4Z"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-5.1 7-11a7 7 0 1 0-14 0c0 5.9 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>`,
  close: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`
};
/* Permanent contact/social dock shown on every page.

   Its links come from CONFIG, which is redrawn when the owner's live settings
   arrive. Calling this a second time refreshes the links in place instead of
   adding a second dock and a second set of document listeners. */
function panelHTML() {
  const whatsappUrl = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`;
  return `
      <div class="social-dock-head"><strong>Contact Mosphat</strong><span>Choose how to reach us</span></div>
      <a class="social-dock-link whatsapp" href="${whatsappUrl}" target="_blank" rel="noopener"><span class="social-dock-icon">${icons.whatsapp}</span><span><strong>WhatsApp</strong><small>Chat on ${escapeHtml(CONFIG.phone)}</small></span></a>
      <a class="social-dock-link instagram" href="${escapeHtml(CONFIG.socials.instagram)}" target="_blank" rel="noopener"><span class="social-dock-icon">${icons.instagram}</span><span><strong>Instagram</strong><small>${escapeHtml(CONFIG.instagramHandle)}</small></span></a>
      <a class="social-dock-link email" href="mailto:${escapeHtml(CONFIG.email)}"><span class="social-dock-icon">${icons.mail}</span><span><strong>Email</strong><small>${escapeHtml(CONFIG.email)}</small></span></a>
      <a class="social-dock-link location" href="${escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener"><span class="social-dock-icon">${icons.pin}</span><span><strong>Location</strong><small>${escapeHtml(CONFIG.address)}</small></span></a>`;
}

export function renderSocialDock() {
  const existing = document.querySelector(".social-dock");
  if (existing) {
    const panel = existing.querySelector(".social-dock-panel");
    if (panel) panel.innerHTML = panelHTML();
    return;
  }

  const dock = document.createElement("div");
  dock.className = "social-dock";
  dock.innerHTML = `
    <div class="social-dock-panel" id="social-dock-panel" hidden>${panelHTML()}</div>
    <button class="social-dock-toggle" type="button" aria-label="Open contact and social links" aria-expanded="false" aria-controls="social-dock-panel">
      <span class="social-dock-toggle-open">${icons.chat}</span><span class="social-dock-toggle-close">${icons.close}</span><span class="social-dock-toggle-label">Contact</span>
    </button>`;
  document.body.append(dock);
  const toggle = dock.querySelector(".social-dock-toggle");
  const panel = dock.querySelector(".social-dock-panel");
  const setOpen = open => { panel.hidden = !open; dock.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); toggle.setAttribute("aria-label", open ? "Close contact and social links" : "Open contact and social links"); };
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  document.addEventListener("click", e => { if (!panel.hidden && !dock.contains(e.target)) setOpen(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { setOpen(false); toggle.focus(); } });
}
