/* Top notice bar, controlled by data/notice.json. */
import { loadJSON } from "../utils/load-json.js";
import { escapeHtml } from "../utils/helpers.js";

export async function renderNotice() {
  let n;
  try { n = await loadJSON("notice"); } catch (e) { console.warn(e); return; }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  if (!n.enabled || !n.message || (n.startDate && today < n.startDate) || (n.endDate && today > n.endDate)) return;
  const href = n.linkUrl && (/^(https?:|tel:|mailto:)/.test(n.linkUrl) ? n.linkUrl : new URL("../../../" + n.linkUrl, import.meta.url).href);
  const bar = document.createElement("aside");
  bar.className = "notice" + "";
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
