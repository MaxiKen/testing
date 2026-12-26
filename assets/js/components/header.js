import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, basePath, escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";

function headerData(){const here=location.pathname.split("/").pop()||"index.html";const loggedIn=StorageService.isLoggedIn();const profile=StorageService.getProfile();return{here,loggedIn,accountHref:pageUrl(loggedIn?"profile.html":"login.html"),accountLabel:loggedIn?(profile?.firstName||"Profile"):"Log in",whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`};}
/* The mobile menu has exactly one open/closed state, applied here and nowhere
   else. The SPA router imports closeMobileNav() so a page swap uses the same
   rules instead of guessing at class names. */
function applyMenuState(header, open) {
  const toggle = header?.querySelector("[data-menu-toggle]");
  const mobile = header?.querySelector("[data-mobile-nav]");
  if (!toggle || !mobile) return false;
  mobile.classList.toggle("open", open);
  /* The `hidden` attribute is the hard guarantee that the panel disappears: the
     CSS pairs it with [hidden]{display:none!important}, so no other rule can keep
     the panel on screen. `.open` is kept for the styling/animation hooks. */
  mobile.hidden = !open;
  header.classList.toggle("menu-open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.textContent = open ? "✕" : "☰";
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  return true;
}

/* Close the mobile menu(s) on the page. Safe to call when nothing is open. */
export function closeMobileNav(root = document) {
  root.querySelectorAll("[data-mobile-nav].open").forEach(mobile => {
    const header = mobile.closest(".site-header") || mobile.parentElement;
    if (!applyMenuState(header, false)) mobile.classList.remove("open");
  });
}

function wireMenu(el) {
  const toggle = el.querySelector("[data-menu-toggle]");
  const mobile = el.querySelector("[data-mobile-nav]");
  if (!toggle || !mobile) return;

  const isOpen = () => mobile.classList.contains("open");
  const setOpen = (open, { focusToggle = false } = {}) => {
    applyMenuState(el, open);
    if (!open && focusToggle) toggle.focus();
  };
  applyMenuState(el, false); /* start collapsed: icon, label and aria in sync */

  toggle.addEventListener("click", e => { e.preventDefault(); setOpen(!isOpen()); });

  /* Closing is deferred to the next task: hiding the panel *during* the click can
     make some browsers drop the link's own default action (the activation target
     is no longer rendered). A 0 ms delay is imperceptible and navigation is never
     put at risk. */
  const closeSoon = () => setTimeout(() => { if (isOpen()) setOpen(false); }, 0);

  /* 1. Delegated, capture phase: runs before the SPA router or any page script,
        whatever they do with the click afterwards. */
  mobile.addEventListener("click", e => {
    if (e.target.closest?.("a, button")) closeSoon();
  }, true);
  /* 2. A direct listener per item, so the collapse does not depend on the event
        travelling anywhere at all. */
  mobile.querySelectorAll("a, button").forEach(item => item.addEventListener("click", closeSoon));
  /* 3. Touch fallback for browsers that never turn the tap into a click: a
        pointerup that did not drag (scroll gestures are ignored) also closes. */
  let pressStart = null;
  mobile.addEventListener("pointerdown", e => { pressStart = { x: e.clientX, y: e.clientY }; }, true);
  mobile.addEventListener("pointerup", e => {
    const start = pressStart;
    pressStart = null;
    if (!e.target.closest?.("a, button")) return;
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) return;
    closeSoon();
  }, true);

  /* Every other way the menu should end up closed. */
  document.addEventListener("spa:navigated", () => setOpen(false));
  /* Restored from the back/forward cache: start from a closed menu again. */
  window.addEventListener("pageshow", e => { if (e.persisted) setOpen(false); });
  window.addEventListener("popstate", () => setOpen(false));
  window.addEventListener("hashchange", () => setOpen(false));
  document.addEventListener("pointerdown", e => {
    if (isOpen() && !el.contains(e.target)) setOpen(false);
  }, true);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && isOpen()) { e.stopPropagation(); setOpen(false, { focusToggle: true }); }
  });

  /* One media-query listener rather than a resize handler firing on every pixel. */
  const desktop = window.matchMedia("(min-width: 981px)");
  const onDesktop = () => { if (desktop.matches) setOpen(false); };
  if (desktop.addEventListener) desktop.addEventListener("change", onDesktop);
  else if (desktop.addListener) desktop.addListener(onDesktop);
  onDesktop();

  updateWishlistCount();
}

export function updateWishlistCount(){const n=StorageService.getWishlist().length;document.querySelectorAll("[data-wishlist-count]").forEach(el=>{el.textContent=n;el.hidden=n===0;});}

/* Single-row compact luxury header */
export function renderHeader(el){if(!el)return;const d=headerData();
 const links=CONFIG.nav.map(n=>`<a href="${n.root?homeUrl():pageUrl(n.page)}" class="${d.here===n.page?"active":""}">${n.label}</a>`).join("");
 el.className="site-header header-compact";
 el.innerHTML=`
  <div class="container compact-header-row">
    <a class="logo compact-logo" data-no-spa href="/">${CONFIG.logoImage?`<img src="${basePath()}${CONFIG.logoImage}" alt="${escapeHtml(CONFIG.businessName)} logo" height="36">`:`<span><strong>Mosphat</strong><em>Luxury Apartment</em></span>`}</a>
    <nav class="compact-nav" aria-label="Main navigation">${links}</nav>
    <div class="header-actions compact-actions">
      <a class="icon-btn" href="${pageUrl("wishlist.html")}" aria-label="Wishlist">♡<span class="count-dot" data-wishlist-count hidden>0</span></a>
      <a class="masthead-account" href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>
      <button class="menu-toggle" data-menu-toggle aria-label="Open menu" aria-expanded="false" aria-controls="mobile-nav">☰</button>
    </div>
  </div>
  <nav class="container mobile-nav masthead-mobile-nav" id="mobile-nav" data-mobile-nav aria-label="Mobile navigation">${links}<a href="${pageUrl("wishlist.html")}">Wishlist</a><a href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>${d.loggedIn?`<a href="${pageUrl("my-bookings.html")}">My bookings</a>`:""}<a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp ${escapeHtml(CONFIG.phone)}</a></nav>`;
 wireMenu(el);}
