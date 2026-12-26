/* App bootstrap: header, footer, search, wishlist, sharing,
   newsletter, FAQ accordions, demo reset. Loaded on every page. */
import { qs, qsa } from "./utils/helpers.js";
import { CONFIG } from "./config.js";
import { applyPromo, renderNotice } from "./components/notice.js";
import { renderHeader, updateWishlistCount } from "./components/header.js";
import { renderFooter } from "./components/footer.js";
import { renderSocialDock } from "./components/social-dock.js";
import { initSearchForms } from "./components/search.js";
import { initRouter } from "./components/router.js";
import { ApiService } from "./services/api-service.js";
import { StorageService } from "./services/storage-service.js";
import { toast } from "./components/notifications.js";
import { confirmModal } from "./components/modal.js";
import { onApartmentsReady } from "./data/apartments.js";
import { APP_VERSION } from "./version.js";
import { isStandalone, canPromptInstall, promptInstall, platform } from "./components/install-app.js";

/* Build stamp — lets you verify every tab is on the latest deploy. */
document.documentElement.setAttribute("data-app-version", APP_VERSION);
window.MOSPHAT_VERSION = APP_VERSION;
console.info(`Mosphat build ${APP_VERSION}`);

/* The shell paints from static config, so a slow apartment list can never hold
   up the header, footer or promo bar. */
renderHeader(qs("#site-header"));
renderFooter(qs("#site-footer"));
initSearchForms();
renderSocialDock();
renderNotice();
initRouter();

/* When the live list finally arrives, refresh the parts of the shell that use
   it (footer location links, search suggestions) without re-running the page. */
onApartmentsReady(() => {
  try {
    renderFooter(qs("#site-footer"));
    initSearchForms();
  } catch (err) { console.warn("Shell refresh skipped:", err); }
});
import "./components/polish.js";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });

  // When a newly deployed service worker takes over, reload once so the tab
  // is guaranteed to be running the newest HTML/JS instead of the old copy.
  let reloading = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
}

/* Safety net for page scripts.
   If a page's script fails to arrive, throws, or its data stalls, the visitor
   would otherwise stare at a "Loading …" line forever. Any page showing a
   .page-loading placeholder gets a plain-language rescue card with a reload
   link — and any successful render replaces it. */
const pageLoadStartedAt = Date.now();

function rescueStalledPage(reason, { minWait = 0 } = {}) {
  if (dataStillLoading()) return;          // it is loading, not stuck
  const placeholder = qs(".page-loading");
  if (!placeholder || !placeholder.isConnected) return;
  if (minWait && Date.now() - pageLoadStartedAt < minWait) return; // harmless early error
  const host = placeholder.parentElement || placeholder;
  host.innerHTML = `<div class="container section"><div class="empty-state">
      <h3>This page did not finish loading</h3>
      <p>Something interrupted it — your connection is probably fine. One more try usually sorts it out.</p>
      <div style="display:flex;gap:.7rem;justify-content:center;flex-wrap:wrap">
        <button type="button" class="btn btn-primary" data-page-retry>Try again</button>
        <a class="btn btn-outline" href="/pages/apartments.html">Browse apartments</a>
      </div>
    </div></div>`;
  console.warn("Page loading did not finish:", reason);
}

/* One retry handler for every "that didn't load" card on the site. */
document.addEventListener("click", e => {
  const button = e.target.closest?.("[data-page-retry]");
  if (!button) return;
  e.preventDefault();
  button.disabled = true;
  button.textContent = "Trying again…";
  location.reload();
});

let pageWatchdog = 0;
/* While the live apartment list is still on its way, a placeholder is expected
   — not broken. Wait for the data layer to settle (it caps itself at ~25s)
   before deciding the page is stuck. */
function dataStillLoading() {
  return window.MOSPHAT_DATA_STATE === "loading" && Date.now() - pageLoadStartedAt < 45000;
}

function armPageWatchdog(delay = 12000) {
  clearTimeout(pageWatchdog);
  const tick = () => {
    if (dataStillLoading()) { pageWatchdog = setTimeout(tick, 1000); return; }
    rescueStalledPage("timed out");
  };
  pageWatchdog = setTimeout(tick, delay);
}
armPageWatchdog();
document.addEventListener("spa:navigated", () => armPageWatchdog(10000));

window.addEventListener("error", event => {
  if (event?.target && event.target !== window && event.target.tagName) return; // resource error
  rescueStalledPage(event?.message || "script error", { minWait: 2500 });
});
window.addEventListener("unhandledrejection", event => {
  rescueStalledPage(event?.reason?.message || String(event?.reason || "promise rejection"), { minWait: 2500 });
});

/* Non-intrusive PWA install prompt (bottom-left pill) */
(function initPwaInstallPrompt() {
  if (isStandalone()) return;
  try { if (localStorage.getItem("mosphat_pwa_dismissed") === "1") return; } catch {}

  const isIos = platform() === "ios";
  const renderPill = () => {
    if (document.getElementById("pwa-install-pill")) return;
    const pill = document.createElement("div");
    pill.id = "pwa-install-pill";
    pill.className = "pwa-install-pill";
    pill.setAttribute("role", "status");
    pill.innerHTML = isIos
      ? `<span>Install <strong>Mosphat</strong>: tap Share → Add to Home Screen</span>
         <button type="button" class="pwa-dismiss" aria-label="Dismiss">×</button>`
      : `<span>Install <strong>Mosphat</strong> App</span>
         <button type="button" class="pwa-install-btn">Install</button>
         <button type="button" class="pwa-dismiss" aria-label="Dismiss">×</button>`;
    pill.querySelector(".pwa-dismiss").onclick = () => {
      try { localStorage.setItem("mosphat_pwa_dismissed", "1"); } catch {}
      pill.remove();
    };
    const installBtn = pill.querySelector(".pwa-install-btn");
    if (installBtn) {
      installBtn.onclick = async () => {
        if (canPromptInstall()) {
          const outcome = await promptInstall();
          if (outcome === "accepted") {
            try { localStorage.setItem("mosphat_pwa_dismissed", "1"); } catch {}
          }
          pill.remove();
        } else if (isIos) {
          toast("Tap Share → Add to Home Screen.");
        } else {
          toast("Open your browser menu (⋮ or Share) → Install app / Add to Home Screen.");
        }
      };
    }
    document.body.appendChild(pill);
  };

  window.addEventListener("appinstalled", () => {
    document.getElementById("pwa-install-pill")?.remove();
  });

  setTimeout(renderPill, 2000);
})();

/* Password visibility eye-toggle on every password input across the site */
const EYE_OPEN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;

function initPasswordToggles(root = document) {
  root.querySelectorAll('input[type="password"]').forEach(input => {
    if (input.dataset.pwBound === "true") return;
    input.dataset.pwBound = "true";
    const wrap = document.createElement("span");
    wrap.className = "pw-wrap";
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pw-toggle";
    btn.setAttribute("aria-label", "Show password");
    btn.innerHTML = EYE_OPEN;
    btn.onclick = () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      btn.innerHTML = show ? EYE_OFF : EYE_OPEN;
    };
    wrap.appendChild(btn);
  });
}
initPasswordToggles();
document.addEventListener("spa:navigated", () => initPasswordToggles());

/* Load live site settings, theme colors & promo bar from Neon Postgres */
let cachedLiveSettings = null;
function applyLiveSettings(settings) {
  if (!settings || typeof settings !== "object") return;
  const root = document.documentElement;
  if (settings.colors) {
    if (settings.colors.primary) root.style.setProperty("--color-primary", settings.colors.primary);
    if (settings.colors.primaryDark) root.style.setProperty("--color-primary-dark", settings.colors.primaryDark);
    if (settings.colors.accent) root.style.setProperty("--color-accent", settings.colors.accent);
    if (settings.colors.bg) root.style.setProperty("--color-bg", settings.colors.bg);
    if (settings.colors.text) root.style.setProperty("--color-text", settings.colors.text);
  }
  if (settings.phone) {
    qsa("[data-config-phone]").forEach(el => { el.textContent = settings.phone; el.href = `tel:${settings.phone.replace(/\s+/g, "")}`; });
  }
  if (settings.whatsapp) {
    qsa("[data-config-whatsapp]").forEach(el => { el.textContent = `Chat on WhatsApp — ${settings.phone || settings.whatsapp}`; el.href = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`; });
  }
  if (settings.email) {
    qsa("[data-config-email]").forEach(el => { el.textContent = settings.email; el.href = `mailto:${settings.email}`; });
  }
  if (settings.address) {
    qsa("[data-config-address]").forEach(el => { el.textContent = settings.address; });
  }
  if (settings.instagramHandle) {
    const igHandle = settings.instagramHandle.trim().replace(/^@/, "");
    qsa("[data-config-instagram]").forEach(el => {
      el.textContent = settings.instagramHandle;
      if (el.tagName === "A") el.href = `https://www.instagram.com/${igHandle}/`;
    });
  }
  if (settings.mapsUrl) {
    qsa("[data-config-maps]").forEach(el => { el.href = settings.mapsUrl; });
  }
  if (settings.heroImages) {
    if (settings.heroImages.main) qsa(".collage-main").forEach(img => { img.src = settings.heroImages.main; });
    if (settings.heroImages.top) qsa(".collage-top").forEach(img => { img.src = settings.heroImages.top; });
    if (settings.heroImages.bottom) qsa(".collage-bottom").forEach(img => { img.src = settings.heroImages.bottom; });
  }
  if (settings.promo) applyPromo(settings.promo);
}

/* Site settings are cached so a returning visitor sees the right phone number,
   WhatsApp link and promo on the first frame instead of popping in later. */
const SETTINGS_CACHE_KEY = "mosphat_site_settings_v1";
function readSettingsCache() {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function writeSettingsCache(settings) {
  try { localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings)); } catch {}
}

const startSettings = readSettingsCache();
if (startSettings) {
  cachedLiveSettings = startSettings;
  applyLiveSettings(startSettings);
}

ApiService.getSiteSettings().then(({ settings }) => {
  cachedLiveSettings = settings || null;
  if (settings) writeSettingsCache(settings);
  applyLiveSettings(cachedLiveSettings);
}).catch(() => {});

document.addEventListener("spa:navigated", () => {
  if (cachedLiveSettings) applyLiveSettings(cachedLiveSettings);
});
qsa("[data-config-phone]").forEach(el => { el.textContent = CONFIG.phone; el.href = `tel:${CONFIG.phoneHref}`; });
qsa("[data-config-whatsapp]").forEach(el => { el.textContent = `Chat on WhatsApp — ${CONFIG.phone}`; el.href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`; });
qsa("[data-config-email]").forEach(el => { el.textContent = CONFIG.email; el.href = `mailto:${CONFIG.email}`; });
qsa("[data-config-address]").forEach(el => { el.textContent = CONFIG.address; });
qsa("[data-config-instagram]").forEach(el => { el.textContent = CONFIG.instagramHandle; el.href = CONFIG.socials.instagram; });
qsa("[data-config-maps]").forEach(el => { el.href = CONFIG.mapsUrl; });

document.addEventListener("click", async e => {
  const photoControl = e.target.closest("[data-card-nav],[data-card-thumb]");
  if (photoControl) {
    const card = photoControl.closest("[data-card-gallery]");
    if (card) {
      const gallery = JSON.parse(decodeURIComponent(card.dataset.cardGallery || "[]"));
      if (gallery.length) {
        let index = Number(card.dataset.cardIndex || 0);
        index = photoControl.hasAttribute("data-card-thumb") ? Number(photoControl.dataset.cardThumb) : (index + Number(photoControl.dataset.cardNav) + gallery.length) % gallery.length;
        card.dataset.cardIndex = index;
        const image = card.querySelector("[data-card-image]");
        if (image) {
          const direction = photoControl.hasAttribute("data-card-thumb") ? 0 : Math.sign(Number(photoControl.dataset.cardNav) || 0);
          image.classList.remove("photo-enter");
          void image.offsetWidth;
          image.dataset.motionDirection = String(direction);
          image.src = gallery[index].src;
          image.alt = gallery[index].alt;
          image.classList.add("photo-enter");
        }
        const counter = card.querySelector("[data-card-count]");
        if (counter) {
          counter.textContent = `${index + 1} / ${gallery.length}`;
          counter.classList.remove("count-pop");
          void counter.offsetWidth;
          counter.classList.add("count-pop");
        }
        card.querySelectorAll("[data-card-thumb]").forEach((thumb, i) => thumb.classList.toggle("active", i === index));
      }
    }
    return;
  }
  const wish = e.target.closest("[data-wishlist]");
  if (wish) {
    const list = StorageService.toggleWishlist(wish.dataset.wishlist);
    const saved = list.includes(wish.dataset.wishlist);
    qsa(`[data-wishlist="${wish.dataset.wishlist}"]`).forEach(b => {
      b.classList.toggle("active", saved);
      b.setAttribute("aria-pressed", saved);
      if (b.classList.contains("wishlist-btn")) b.textContent = saved ? "♥" : "♡";
    });
    updateWishlistCount();
    toast(saved ? "Saved to your wishlist." : "Removed from your wishlist.");
    document.dispatchEvent(new CustomEvent("wishlist-changed"));
    return;
  }
  const share = e.target.closest("[data-share]");
  if (share) {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title: document.title, url }); } catch {} }
    else {
      try { await navigator.clipboard.writeText(url); toast("Link copied — share it anywhere."); }
      catch { toast(url); }
    }
    return;
  }
  const reset = e.target.closest("[data-reset-demo]");
  if (reset) {
    const ok = await confirmModal({ title: "Reset demo data?",
      message: "This clears your wishlist, demo profile, demo bookings and preferences stored in this browser.",
      confirmText: "Reset everything" });
    if (ok) { StorageService.resetDemo(); toast("Demo data cleared."); setTimeout(() => location.reload(), 700); }
  }
});

qsa("[data-newsletter]").forEach(form => form.addEventListener("submit", e => {
  e.preventDefault();
  toast("Thanks for joining! We'll keep you updated with new stays and offers.");
  form.reset();
}));

/* FAQ / generic accordions */
qsa(".accordion-item").forEach(item => {
  const btn = item.querySelector(".accordion-btn");
  btn?.addEventListener("click", () => {
    const open = item.classList.toggle("open");
    btn.setAttribute("aria-expanded", open);
  });
});


/* ============================================================
   Motion layer: scroll reveals, header state, gentle hero
   parallax and stat count-up. Progressive enhancement only;
   content remains visible if this code cannot run.
   ============================================================ */
const motionReducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const revealSelector = [
  "main .section-head",
  "main .property-card",
  "main .location-card",
  "main .why-card",
  "main .review-card",
  "main .info-card",
  "main .form-card",
  "main .booking-card",
  "main .summary-card",
  "main .calendar",
  "main .details-section",
  "main .accordion-item",
  "main .gallery",
  "main .map-placeholder",
  "main .apartments-map-panel",
  "main .home-cta",
  "main .manifesto-grid > *",
  "main .page-hero .container > *",
  "main .booking-row",
  "footer .footer-cta",
  "footer .footer-grid > *"
].join(",");

let revealObserver = null;

function registerReveal(el) {
  if (!el || el.dataset.motionBound === "true") return;
  el.dataset.motionBound = "true";
  el.classList.add("motion-reveal");

  const siblings = el.parentElement
    ? [...el.parentElement.children].filter(child => child.matches(revealSelector))
    : [];
  const siblingIndex = Math.max(0, siblings.indexOf(el));
  el.style.setProperty("--motion-delay", `${Math.min(siblingIndex, 5) * 70}ms`);

  el.addEventListener("transitionend", event => {
    if (event.propertyName === "opacity" && el.classList.contains("is-visible")) {
      el.classList.add("motion-settled");
    }
  });

  if (motionReducedQuery.matches || !("IntersectionObserver" in window)) {
    el.classList.add("is-visible", "motion-settled");
    return;
  }
  revealObserver?.observe(el);
}

function scanForReveals(root = document) {
  if (root.nodeType === 1 && root.matches(revealSelector)) registerReveal(root);
  root.querySelectorAll?.(revealSelector).forEach(registerReveal);
}

function animateStat(el) {
  const target = Number.parseInt(el.textContent, 10);
  if (!Number.isFinite(target) || target <= 0 || motionReducedQuery.matches) return;
  const duration = 750;
  const start = performance.now();
  const tick = now => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = String(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(tick);
  };
  el.textContent = "0";
  requestAnimationFrame(tick);
}

function initMotion() {
  document.documentElement.classList.add("motion-ready");

  if ("IntersectionObserver" in window && !motionReducedQuery.matches) {
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
  }

  scanForReveals();

  if ("MutationObserver" in window) {
    const mutationObserver = new MutationObserver(mutations => {
      mutations.forEach(mutation => {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === 1) scanForReveals(node);
        });
      });
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });
  }

  let scrollTicking = false;
  const updateScrollState = () => {
    document.body.classList.toggle("is-scrolled", window.scrollY > 24);
    scrollTicking = false;
  };
  updateScrollState();
  window.addEventListener("scroll", () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(updateScrollState);
  }, { passive: true });

  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (finePointer.matches && !motionReducedQuery.matches) {
    document.querySelectorAll(".home-hero-1-media, .app-home-media, .editorial-collage").forEach(hero => {
      hero.addEventListener("pointermove", event => {
        const rect = hero.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
        hero.style.setProperty("--mx", x.toFixed(3));
        hero.style.setProperty("--my", y.toFixed(3));
      });
      hero.addEventListener("pointerleave", () => {
        hero.style.setProperty("--mx", "0");
        hero.style.setProperty("--my", "0");
      });
    });
  }

  document.querySelectorAll("[data-stat-apartments], [data-stat-locations]").forEach(animateStat);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initMotion, { once: true });
} else {
  initMotion();
}
