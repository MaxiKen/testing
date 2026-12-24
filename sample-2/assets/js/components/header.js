import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, basePath, escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";

function headerData(){const here=location.pathname.split("/").pop()||"index.html";const loggedIn=StorageService.isLoggedIn();const profile=StorageService.getProfile();return{here,loggedIn,accountHref:pageUrl(loggedIn?"profile.html":"login.html"),accountLabel:loggedIn?(profile?.firstName||"Profile"):"Log in",whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`};}
function wireMenu(el){const toggle=el.querySelector("[data-menu-toggle]");const mobile=el.querySelector("[data-mobile-nav]");toggle?.addEventListener("click",()=>{const open=mobile.classList.toggle("open");toggle.setAttribute("aria-expanded",open);toggle.textContent=open?"✕":"☰";});updateWishlistCount();}
export function updateWishlistCount(){const n=StorageService.getWishlist().length;document.querySelectorAll("[data-wishlist-count]").forEach(el=>{el.textContent=n;el.hidden=n===0;});}

/* SAMPLE 2 — app-style header: search pill, category strip, bottom nav. */
export function renderHeader(el){if(!el)return;const d=headerData();
 const links=CONFIG.nav.map(n=>`<a href="${n.root?homeUrl():pageUrl(n.page)}" class="${d.here===n.page?"active":""}">${n.label}</a>`).join("");
 const category=(label,query)=>`<a href="${pageUrl("apartments.html")}${query?`?q=${encodeURIComponent(query)}`:""}">${label}</a>`;
 el.className="site-header header-app";
 el.innerHTML=`
  <div class="container app-header-inner">
   <a class="logo app-logo" href="${homeUrl()}">${CONFIG.logoImage?`<img src="${basePath()}${CONFIG.logoImage}" alt="${escapeHtml(CONFIG.businessName)} logo" height="38">`:`<span class="logo-mark" aria-hidden="true">${escapeHtml(CONFIG.logoText)}</span>`}<span><strong>Mosphat</strong><small>Luxury Apartment</small></span></a>
   <a class="header-search-pill" href="${pageUrl("apartments.html")}" aria-label="Search apartments in Mabushi, Abuja"><span class="header-search-icon">⌕</span><span><strong>Mabushi, Abuja</strong><small>Choose dates · Add guests</small></span><span class="header-search-go">Search</span></a>
   <nav class="main-nav app-main-nav" aria-label="Main navigation">${links}</nav>
   <div class="header-actions app-actions"><a class="icon-btn" href="${pageUrl("wishlist.html")}" aria-label="Wishlist">♡<span class="count-dot" data-wishlist-count hidden>0</span></a><a class="btn btn-primary btn-sm" href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a><button class="menu-toggle" data-menu-toggle aria-label="Open menu" aria-expanded="false">☰</button></div>
  </div>
  <nav class="container category-strip" aria-label="Apartment categories">${category("All stays","")}${category("⌖ Mabushi","Mabushi")}${category("Studio","Studio")}${category("One-bedroom","One-Bedroom")}${category("Two-bedroom","Two-Bedroom")}<a href="${pageUrl("booking-lookup.html")}">Find my booking</a><a class="category-whatsapp" href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp us</a></nav>
  <nav class="mobile-nav app-mobile-nav" data-mobile-nav aria-label="Mobile navigation">${links}<a href="${pageUrl("wishlist.html")}">Wishlist</a><a href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>${d.loggedIn?`<a href="${pageUrl("my-bookings.html")}">My bookings</a>`:""}</nav>
  <nav class="bottom-nav" aria-label="Quick navigation"><a href="${homeUrl()}" class="${d.here==="index.html"?"active":""}"><span>⌂</span>Home</a><a href="${pageUrl("apartments.html")}" class="${d.here==="apartments.html"?"active":""}"><span>▦</span>Apartments</a><a href="${pageUrl("locations.html")}" class="${d.here==="locations.html"?"active":""}"><span>⌖</span>Location</a><a href="${pageUrl("wishlist.html")}" class="${d.here==="wishlist.html"?"active":""}"><span>♡</span>Saved</a><a href="${d.accountHref}"><span>○</span>${escapeHtml(d.accountLabel)}</a></nav>`;
 wireMenu(el);}
