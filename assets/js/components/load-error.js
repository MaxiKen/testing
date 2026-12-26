/* The one "that didn't load" card used across the site.
   Its retry button is handled once, globally, in app.js via [data-page-retry],
   so a page module never has to wire up its own handler. */
import { CONFIG } from "../config.js";
import { escapeHtml } from "../utils/helpers.js";

export function loadErrorHTML({
  title = "We couldn't load this page",
  message = "Our listings did not arrive in time — this is usually a slow connection. Try again in a moment.",
  inline = false,
} = {}) {
  const wa = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage || "Hello, I need help with the website.")}`;
  return `<div class="empty-state load-error"${inline ? ' style="grid-column:1/-1"' : ""}>
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(message)}</p>
    <div class="load-error-actions">
      <button type="button" class="btn btn-primary" data-page-retry>Try again</button>
      <a class="btn btn-outline" href="${wa}" target="_blank" rel="noopener">Message us on WhatsApp</a>
    </div>
  </div>`;
}
