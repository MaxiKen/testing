/* Top promo/notice bar — prioritizes live Admin Panel settings (/api/site-settings), falling back to data/notice.json. */
import { loadJSON } from "../utils/load-json.js";
import { escapeHtml } from "../utils/helpers.js";

export async function renderNotice() {
  document.getElementById("notice-bar")?.remove();

  let n = null;
  try {
    const res = await fetch("/api/site-settings", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const promo = data?.settings?.promo;
      if (promo && typeof promo === "object") {
        n = {
          enabled: Boolean(promo.enabled),
          badge: promo.badge || "",
          message: promo.text || "",
          linkText: promo.linkText || "",
          linkUrl: promo.linkUrl || "",
          scroll: true,
        };
      }
    }
  } catch {}

  if (!n) {
    try { n = await loadJSON("notice"); } catch (e) { console.warn(e); return; }
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  if (!n.enabled || !n.message || (n.startDate && today < n.startDate) || (n.endDate && today > n.endDate)) return;

  const href = n.linkUrl
    ? (/^(https?:|tel:|mailto:|\/)/.test(n.linkUrl) ? n.linkUrl : "/" + n.linkUrl.replace(/^\.?\//, ""))
    : "";

  const bar = document.createElement("aside");
  bar.id = "notice-bar";
  bar.className = "notice";
  bar.setAttribute("aria-label", "Announcement");
  bar.innerHTML = `${n.badge ? `<strong class="notice-badge">${escapeHtml(n.badge)}</strong>` : ""}
    <div class="notice-track"><span>${escapeHtml(n.message)}</span></div>
    ${href && n.linkText ? `<a href="${escapeHtml(href)}">${escapeHtml(n.linkText)} →</a>` : ""}
    <button type="button" aria-label="Dismiss announcement">×</button>`;
  bar.querySelector("button").onclick = () => bar.remove();
  (document.querySelector("main") || document.body).prepend(bar);
  const track = bar.querySelector(".notice-track");
  if (n.scroll && track.firstElementChild.textContent.length * 8 > track.clientWidth) bar.classList.add("notice-scroll");
}
