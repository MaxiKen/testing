/* Top promo/notice bar.
   One renderer, one markup shape: every update only rewrites text, so the bar
   can never change height after it appears. It is painted from a local cache on
   the first frame (no pop-in, no page jump) and then confirmed against Admin →
   Site Settings (/api/site-settings), falling back to data/notice.json. */
import { loadJSON } from "../utils/load-json.js";

const CACHE_KEY = "mosphat_promo_v1";
const DISMISS_KEY = "mosphat_promo_dismissed_v1";
let demoFetched = false;

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(n) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(n)); } catch {}
}

function clearCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch {}
}

/* A dismissal only silences the exact message that was closed. Change the promo
   in Admin → Site Settings and it shows again, without any cache-busting. */
function signature(n) {
  return [n.badge, n.message, n.linkText, n.linkUrl].join("|");
}

function isDismissed(n) {
  try { return localStorage.getItem(DISMISS_KEY) === signature(n); } catch { return false; }
}

function rememberDismiss(n) {
  try { localStorage.setItem(DISMISS_KEY, signature(n)); } catch {}
}

/* Accepts either an Admin promo object ({ enabled, text, badge, ... }) or a
   data/notice.json object ({ enabled, message, ... }). Always returns the same
   small shape, or null when there is nothing to show. */
function normalise(raw) {
  if (!raw || typeof raw !== "object") return null;
  const message = String(raw.message ?? raw.text ?? "").trim();
  if (raw.enabled === false || !message) return null;
  return {
    badge: String(raw.badge || "").trim(),
    message,
    linkText: String(raw.linkText || "").trim(),
    linkUrl: String(raw.linkUrl || "").trim(),
    startDate: String(raw.startDate || "").trim(),
    endDate: String(raw.endDate || "").trim(),
  };
}

function inWindow(n) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  if (n.startDate && today < n.startDate) return false;
  if (n.endDate && today > n.endDate) return false;
  return true;
}

function safeHref(value) {
  const url = String(value || "").trim();
  if (!url) return "";
  if (/^(https?:|tel:|mailto:)/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return "";   // javascript: and friends
  if (url.startsWith("//")) return "https:" + url;
  return "/" + url.replace(/^\.?\//, "");
}

/* One element, created once. Later updates only touch text nodes. */
function ensureBar() {
  let bar = document.getElementById("notice-bar");
  if (bar) return bar;

  bar = document.createElement("aside");
  bar.id = "notice-bar";
  bar.className = "notice-bar";
  bar.setAttribute("aria-label", "Announcement");
  bar.innerHTML = `
    <strong class="notice-badge" hidden></strong>
    <div class="notice-track">
      <div class="notice-marquee">
        <span class="notice-text"></span>
        <span class="notice-text" aria-hidden="true"></span>
      </div>
    </div>
    <a class="notice-link" hidden></a>
    <button type="button" class="notice-close" aria-label="Dismiss announcement">×</button>`;

  bar.querySelector(".notice-close").addEventListener("click", () => {
    const current = readCache();
    if (current) rememberDismiss(current);
    bar.remove();
  });

  /* Sits directly above <main>, not inside it: the router swaps <main> on every
     soft navigation, and a bar nested inside would vanish and reappear late. */
  const anchor = document.querySelector("main");
  if (anchor?.parentNode) anchor.parentNode.insertBefore(bar, anchor);
  else (anchor || document.body).prepend(bar);
  return bar;
}

/* Decide between "one tidy line" and "gently scrolling" — measured after
   layout, on resize, and once fonts finish loading. Never changes height. */
function syncOverflow(bar) {
  const track = bar.querySelector(".notice-track");
  const marquee = bar.querySelector(".notice-marquee");
  if (!track || !marquee) return;
  const single = bar.querySelector(".notice-text");
  const overflowing = single.scrollWidth > track.clientWidth + 2;
  bar.classList.toggle("notice-scroll", overflowing);
  if (overflowing) {
    const twin = bar.querySelectorAll(".notice-text")[1];
    if (twin && twin.textContent !== single.textContent) twin.textContent = single.textContent;
  }
}

function measureLater(bar) {
  requestAnimationFrame(() => {
    syncOverflow(bar);
    requestAnimationFrame(() => syncOverflow(bar));
  });
  if (document.fonts?.ready) document.fonts.ready.then(() => syncOverflow(bar)).catch(() => {});
}

let resizeBound = false;
function bindResize() {
  if (resizeBound) return;
  resizeBound = true;
  let timer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const bar = document.getElementById("notice-bar");
      if (bar) syncOverflow(bar);
    }, 120);
  });
}

/* Paint (or remove) the bar for a given promo. Idempotent. */
export function applyPromo(raw, { cache = true } = {}) {
  const n = normalise(raw);

  if (cache) {
    if (n) writeCache(n);
    else clearCache();
  }

  const existing = document.getElementById("notice-bar");
  if (!n || isDismissed(n) || !inWindow(n)) {
    existing?.remove();
    return;
  }

  const bar = ensureBar();
  bar.hidden = false;

  const badge = bar.querySelector(".notice-badge");
  if (n.badge) {
    badge.textContent = n.badge;
    badge.hidden = false;
  } else {
    badge.textContent = "";
    badge.hidden = true;
  }

  const texts = bar.querySelectorAll(".notice-text");
  if (texts[0].textContent !== n.message) {
    texts[0].textContent = n.message;
    if (texts[1]) texts[1].textContent = n.message;
  }

  const link = bar.querySelector(".notice-link");
  const href = safeHref(n.linkUrl);
  if (href && n.linkText) {
    link.textContent = `${n.linkText} →`;
    link.setAttribute("href", href);
    link.hidden = false;
  } else {
    link.hidden = true;
    link.textContent = "";
    link.removeAttribute("href");
  }

  bar.classList.remove("notice-scroll");
  measureLater(bar);
  bindResize();
}

/* Bootstrap: painted from cache immediately, then refreshed from the server. */
export async function renderNotice() {
  const cached = readCache();
  if (cached) applyPromo(cached, { cache: false });

  let answered = false;
  let promo = null;
  try {
    const res = await fetch("/api/site-settings", { cache: "no-store" });
    if (res.ok) {
      answered = true;
      const data = await res.json();
      const live = data?.settings?.promo;
      if (live && typeof live === "object") promo = live;
    }
  } catch {}

  /* The server answered: trust it completely (no promo means no bar). */
  if (answered) {
    applyPromo(promo);
    return;
  }

  /* API unreachable (local preview, outage): fall back to data/notice.json
     once, and only if the cache has nothing better to show. */
  if (demoFetched || cached) return;
  demoFetched = true;
  try {
    const demo = await loadJSON("notice");
    if (demo && typeof demo === "object") applyPromo(demo, { cache: false });
    else applyPromo(null);
  } catch {
    applyPromo(null);
  }
}
