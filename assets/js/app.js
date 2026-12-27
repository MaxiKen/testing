/* App bootstrap: header, footer, search, wishlist, sharing,
   newsletter, FAQ accordions, demo reset. Loaded on every page.
   install-app.js comes first on purpose: the browser fires its one
   beforeinstallprompt event early, so its listener has to exist as soon as
   possible. Nothing here waits on the API any more — config.js renders from
   static defaults and layers live settings on when they arrive. */
import { isStandalone, canPromptInstall, promptInstall, supportsDirectInstall, manualInstallHint, onInstallAvailable } from "./components/install-app.js";
import { qs, qsa } from "./utils/helpers.js";
import { CONFIG, siteSettingsReady, onSettingsChanged, applyColors } from "./config.js";
import { renderNotice } from "./components/notice.js";
import { renderHeader, updateWishlistCount, updateAccountState } from "./components/header.js";
import { renderFooter } from "./components/footer.js";
import { renderSocialDock } from "./components/social-dock.js";
import { initNewsletterForms } from "./components/newsletter.js";
import { initSearchForms } from "./components/search.js";
import { initRouter } from "./components/router.js";
import { StorageService } from "./services/storage-service.js";
import { toast } from "./components/notifications.js";
import { confirmModal } from "./components/modal.js";
import { APP_VERSION } from "./version.js";
import { ensurePageScope } from "./utils/page-scope.js";
import { onApartmentsChanged } from "./data/apartments.js";
import { SessionService } from "./services/session-service.js";

/* Build stamp — lets you verify every tab is on the latest deploy. */
document.documentElement.setAttribute("data-app-version", APP_VERSION);
window.MOSPHAT_VERSION = APP_VERSION;
console.info(`Mosphat build ${APP_VERSION}`);

renderHeader(qs("#site-header"));
renderFooter(qs("#site-footer"));
initSearchForms();
renderSocialDock();
/* The first page's listener scope. The router closes it on the first
   navigation, so a directly-loaded page is cleaned up like a soft-loaded one. */
ensurePageScope();
initRouter();

/* Who is signed in, according to the server. The header paints immediately from
   the cache and is corrected the moment /api/me answers. */
SessionService.onChange(() => updateAccountState());
SessionService.refresh();
import "./components/polish.js";

/* ---------- updates, without throwing away what the guest is doing ----------

   A deploy used to reload every open tab the moment the new worker activated —
   including a tab in the middle of a booking form. Now:
     - the new worker installs and waits (sw.js no longer calls skipWaiting),
     - a quiet "new version" pill appears, and reloading is the guest's choice,
     - a tab in the background reloads by itself, because nobody is looking at it,
     - a click sends SKIP_WAITING and reloads once the new worker takes over. */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => {
        reg.update().catch(() => {});
        announceWaitingWorker(reg);
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed") announceWaitingWorker(reg);
          });
        });
      })
      .catch(() => {});
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });

  function announceWaitingWorker(reg) {
    if (!reg.waiting || !navigator.serviceWorker.controller) return;
    /* Background tab: nobody is looking, so just take the update. */
    if (document.visibilityState === "hidden") {
      reg.waiting.postMessage({ type: "SKIP_WAITING" });
      return;
    }
    showUpdatePill(() => reg.waiting?.postMessage({ type: "SKIP_WAITING" }));
  }
}

function showUpdatePill(applyUpdate) {
  if (document.getElementById("update-pill")) return;
  const pill = document.createElement("div");
  pill.id = "update-pill";
  pill.className = "update-pill";
  pill.setAttribute("role", "status");
  pill.innerHTML = `<span>A new version of the site is ready.</span>
    <button type="button" class="btn btn-sm btn-primary">Reload</button>
    <button type="button" class="btn btn-sm btn-outline" data-dismiss>Later</button>`;
  pill.querySelector("button").addEventListener("click", () => {
    pill.querySelector("button").disabled = true;
    pill.querySelector("button").textContent = "Reloading…";
    applyUpdate();
  });
  pill.querySelector("[data-dismiss]").addEventListener("click", () => pill.remove());
  document.body.append(pill);
}

/* Non-intrusive PWA install prompt (bottom-left pill).
   On browsers that install directly (Chrome, Edge, Opera, Samsung Internet —
   Android and desktop) the pill appears only once the browser has actually
   handed us its install prompt, and its button opens the real install dialog.
   Everywhere without that API (iPhone/iPad, Firefox, Safari on a Mac, in-app
   browsers) the pill carries plain how-to steps instead of a dead button. */
(function initPwaInstallPrompt() {
  if (isStandalone()) return;
  try { if (localStorage.getItem("mosphat_pwa_dismissed") === "1") return; } catch {}

  const dismiss = () => {
    try { localStorage.setItem("mosphat_pwa_dismissed", "1"); } catch {}
    document.getElementById("pwa-install-pill")?.remove();
  };

  const buildPill = html => {
    const pill = document.createElement("div");
    pill.id = "pwa-install-pill";
    pill.className = "pwa-install-pill";
    pill.setAttribute("role", "status");
    pill.innerHTML = html;
    pill.querySelector(".pwa-dismiss").onclick = dismiss;
    return pill;
  };

  /* Direct install: one button, and the browser's own dialog does the work. */
  const showInstallPill = () => {
    if (!canPromptInstall()) return; /* only once the prompt is in hand */
    if (document.getElementById("pwa-install-pill")) return;
    const pill = buildPill(`<span>Install <strong>Mosphat</strong> App</span>
      <button type="button" class="pwa-install-btn">Install</button>
      <button type="button" class="pwa-dismiss" aria-label="Dismiss">×</button>`);
    pill.querySelector(".pwa-install-btn").onclick = async () => {
      const outcome = await promptInstall();
      if (outcome === "accepted") { dismiss(); return; }
      if (outcome === "dismissed") { pill.remove(); return; }
      toast("The install dialog is not ready yet — tap Install again.");
    };
    document.body.append(pill);
  };

  /* No install API here, so say how it is done and give no button to press. */
  const showHowToPill = () => {
    if (document.getElementById("pwa-install-pill")) return;
    document.body.append(buildPill(`<span>Install <strong>Mosphat</strong>: ${manualInstallHint()}</span>
      <button type="button" class="pwa-dismiss" aria-label="Dismiss">×</button>`));
  };

  window.addEventListener("appinstalled", dismiss);

  if (supportsDirectInstall()) {
    showInstallPill();
    onInstallAvailable(showInstallPill); /* fires if the prompt is still on its way */
  } else {
    setTimeout(showHowToPill, 2000);
  }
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
/* Password fields are also added later (the account step on the booking page),
   so pick those up too. initPasswordToggles skips inputs it has already done. */
if ("MutationObserver" in window) {
  new MutationObserver(() => initPasswordToggles()).observe(document.body, { childList: true, subtree: true });
}

/* Live site settings: theme colours, hero photos and the promo bar come from
   the admin panel. config.js has already merged the settings into CONFIG by the
   time this runs; here we repaint the parts of the page that were drawn from
   the static defaults. Nothing waited for this request, so a slow or failed
   /api/site-settings costs a colour change, not a blank page. */
let cachedLiveSettings = null;

/* Contact details in the footer/header markup that carry no data-config hook. */
function applyConfigPlaceholders(root = document) {
  qsa("[data-config-phone]", root).forEach(el => { el.textContent = CONFIG.phone; el.href = `tel:${CONFIG.phoneHref}`; });
  qsa("[data-config-whatsapp]", root).forEach(el => { el.textContent = `Chat on WhatsApp — ${CONFIG.phone}`; el.href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`; });
  qsa("[data-config-email]", root).forEach(el => { el.textContent = CONFIG.email; el.href = `mailto:${CONFIG.email}`; });
  qsa("[data-config-address]", root).forEach(el => { el.textContent = CONFIG.address; });
  qsa("[data-config-instagram]", root).forEach(el => { el.textContent = CONFIG.instagramHandle; el.href = CONFIG.socials.instagram; });
  qsa("[data-config-maps]", root).forEach(el => { el.href = CONFIG.mapsUrl; });
}

function applyLiveSettings(settings) {
  if (!settings || typeof settings !== "object") return;
  applyColors(settings);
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
    const hero = settings.heroImages;
    const put = (selector, url) => qsa(selector).forEach(img => {
      if (url) { img.src = url; img.hidden = false; }
      else { img.removeAttribute("src"); img.hidden = true; }
    });
    put(".collage-main", hero.main);
    put(".collage-top", hero.top);
    put(".collage-bottom", hero.bottom);
    /* Only shown when the owner turns it on AND at least one photo is set, so
       the hero never reserves space it cannot fill. */
    const hasPhoto = Boolean(hero.main || hero.top || hero.bottom);
    const hasSide = Boolean(hero.top || hero.bottom);
    qsa("#hero-collage").forEach(box => {
      box.hidden = !(hero.enabled === true && hasPhoto);
      /* One photo alone would leave a hole in the two-column grid. */
      box.classList.toggle("single", !hasSide);
    });
  }
  /* The promo bar is rendered by components/notice.js only — see below. */
}

/* The header and footer were drawn from data/site.json defaults. Now that the
   owner's settings are in, redraw them once so a changed business name or
   address is correct everywhere, including places with no data-config hook. */
let chromeRedrawn = false;
function redrawChrome() {
  if (chromeRedrawn) return;
  chromeRedrawn = true;
  renderHeader(qs("#site-header"));
  renderFooter(qs("#site-footer"));
  renderSocialDock();
  initSearchForms();
  initNewsletterForms();
  updateWishlistCount();
  applyConfigPlaceholders();
}

/* Everything the header, footer and dock are drawn from. If the live settings
   do not change any of it, the page is left exactly as it is — no needless
   re-render, no lost focus, no flicker. */
const CHROME_KEYS = ["businessName", "logoImage", "phone", "phoneHref", "whatsapp", "whatsappMessage",
  "email", "address", "mapsUrl", "instagramHandle", "socials", "nav", "office"];
const chromeSnapshot = () => JSON.stringify(CHROME_KEYS.map(key => CONFIG[key] ?? null));
const bootChrome = chromeSnapshot();

siteSettingsReady.then(({ ok, settings }) => {
  if (!ok) return; /* static defaults stay; nothing hangs waiting for the API */
  cachedLiveSettings = settings || null;
  applyLiveSettings(cachedLiveSettings);
  if (chromeSnapshot() !== bootChrome) redrawChrome();
  return settings?.promo;
}).then(promo => renderNotice(promo));

document.addEventListener("spa:navigated", () => {
  if (cachedLiveSettings) applyLiveSettings(cachedLiveSettings);
});

/* The footer's location links are derived from the apartment list, which
   arrives after the footer is drawn. Redraw the footer once it lands instead of
   leaving "Coming soon" there for the rest of the visit. */
onApartmentsChanged(() => {
  renderFooter(qs("#site-footer"));
  initNewsletterForms();
});

applyConfigPlaceholders();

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
});

initNewsletterForms();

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
