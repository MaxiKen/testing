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

  /* Tapping any item in the menu collapses it. Capture phase on the menu itself,
     so it happens before the SPA router (or any page script) sees the click and
     regardless of whether that click ends up navigating. This covers mouse taps,
     touch taps, and keyboard activation, which all end in a click. Same-page and
     #anchor links do not reload, so they must collapse it too — they do. */
  mobile.addEventListener("click", e => {
    if (e.target.closest?.("a, button")) setOpen(false);
  }, true);

  /* Every other way the menu should end up closed. */
  document.addEventListener("spa:navigated", () => setOpen(false));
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
