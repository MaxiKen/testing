/* Top promo/notice bar.

   One renderer, one markup. app.js hands over the live Admin Panel promo once
   /api/site-settings resolves; if there is no live promo (or the request fails)
   data/notice.json is used instead. Nothing else may rewrite this bar — a second
   code path rebuilding it with different markup is what made it change size
   after appearing and threw the dismiss button away.

   Three rules keep it stable:
   - it is mounted as a sibling *before* <main>, so the SPA router (which swaps
     <main>) cannot wipe it on soft navigation;
   - a promo already on screen is left untouched instead of being rebuilt;
   - a dismissal is remembered per promo text, so it survives reloads while a
     newly written promo still shows up. */
import { loadJSON } from "../utils/load-json.js";
import { escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";

let dismissedThisSession = "";

/* Admin settings say `text`; notice.json says `message`. Everything else matches. */
function normalise(promo) {
  if (!promo || typeof promo !== "object") return null;
  return {
    enabled: promo.enabled === true,
    badge: String(promo.badge || "").trim(),
    message: String(promo.text ?? promo.message ?? "").trim(),
    linkText: String(promo.linkText || "").trim(),
    linkUrl: String(promo.linkUrl || "").trim(),
    startDate: promo.startDate || "",
    endDate: promo.endDate || "",
  };
}

/* Identifies "this promo". Editing the text (or link) in the admin panel makes a
   new promo, so a previous dismissal no longer hides it. */
const signatureOf = n => [n.message, n.badge, n.linkText, n.linkUrl].join("|");

/* https/tel/mailto pass through; any other scheme (javascript:, data: …) is
   dropped instead of being "fixed up" into a broken link; bare paths become
   root-relative so they work from /pages/* too. */
function safeHref(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (/^(https?:|tel:|mailto:)/i.test(raw)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return "";
  return "/" + raw.replace(/^\/+/, "");
}

export function noticeHTML(n) {
  const href = n.linkUrl ? safeHref(n.linkUrl) : "";
  return `${n.badge ? `<strong class="notice-badge">${escapeHtml(n.badge)}</strong>` : ""}
    <div class="notice-track"><span>${escapeHtml(n.message)}</span></div>
    ${href && n.linkText ? `<a href="${escapeHtml(href)}">${escapeHtml(n.linkText)} →</a>` : ""}
    <button type="button" aria-label="Dismiss announcement">×</button>`;
}

/* livePromo: the `promo` object from /api/site-settings, or nothing at all. */
export async function renderNotice(livePromo) {
  let n = normalise(livePromo);
  const fromLive = Boolean(n);
  if (!n) {
    try { n = normalise(await loadJSON("notice")); } catch (err) { console.warn(err); return; }
  }
  if (!n) return;

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const live = n.enabled && n.message
    && !(n.startDate && today < n.startDate)
    && !(n.endDate && today > n.endDate);
  const signature = signatureOf(n);
  const current = document.getElementById("notice-bar");

  /* Only a live "switched off" is authoritative; an empty data/notice.json must
     never tear down a promo the admin has published. */
  if (!live) { if (fromLive) current?.remove(); return; }
  if (dismissedThisSession === signature || StorageService.getDismissedPromo() === signature) {
    current?.remove();
    return;
  }
  /* Already showing this exact promo: leave it alone (no reflow, no lost focus). */
  if (current && current.dataset.signature === signature) return;
  current?.remove();

  const bar = document.createElement("aside");
  bar.id = "notice-bar";
  bar.dataset.signature = signature;
  bar.setAttribute("aria-label", "Announcement");
  bar.innerHTML = noticeHTML(n);
  bar.querySelector("button").onclick = () => {
    dismissedThisSession = signature;
    StorageService.dismissPromo(signature);
    bar.remove();
  };

  /* The bar sizes itself to the text and wraps when the message needs more room,
     so a one-line promo stays a small pill. There is no marquee: text sliding
     out of the bar left an empty coloured band behind, which read as a big
     empty banner. */
  const main = document.querySelector("main");
  if (main) main.before(bar); else document.body.prepend(bar);
}
