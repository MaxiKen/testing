import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, basePath, escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";

function headerData(){const here=location.pathname.split("/").pop()||"index.html";const loggedIn=StorageService.isLoggedIn();const profile=StorageService.getProfile();return{here,loggedIn,accountHref:pageUrl(loggedIn?"profile.html":"login.html"),accountLabel:loggedIn?(profile?.firstName||"Profile"):"Log in",whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`};}
function wireMenu(el){const toggle=el.querySelector("[data-menu-toggle]");const mobile=el.querySelector("[data-mobile-nav]");toggle?.addEventListener("click",()=>{const open=mobile.classList.toggle("open");toggle.setAttribute("aria-expanded",open);toggle.textContent=open?"✕":"☰";});updateWishlistCount();}
export function updateWishlistCount(){const n=StorageService.getWishlist().length;document.querySelectorAll("[data-wishlist-count]").forEach(el=>{el.textContent=n;el.hidden=n===0;});}

/* SAMPLE 3 — editorial masthead. */
export function renderHeader(el){if(!el)return;const d=headerData();
 const links=CONFIG.nav.map(n=>`<a href="${n.root?homeUrl():pageUrl(n.page)}" class="${d.here===n.page?"active":""}">${n.label}</a>`).join("");
 el.className="site-header header-masthead";
 el.innerHTML=`
  <div class="masthead-top"><div class="container"><span>Boya Street, behind Item 7 · Mabushi, Abuja</span><span class="masthead-top-links"><a href="${escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener">Directions</a><a href="${d.whatsappUrl}" target="_blank" rel="noopener">${escapeHtml(CONFIG.phone)}</a><a href="${escapeHtml(CONFIG.socials.instagram)}" target="_blank" rel="noopener">${escapeHtml(CONFIG.instagramHandle)}</a></span></div></div>
  <div class="container masthead-main"><button class="menu-toggle" data-menu-toggle aria-label="Open menu" aria-expanded="false">☰</button><span class="masthead-side">Est. Abuja</span><a class="logo masthead-logo" data-no-spa href="/">${CONFIG.logoImage?`<img src="${basePath()}${CONFIG.logoImage}" alt="${escapeHtml(CONFIG.businessName)} logo" height="46">`:`<span><strong>Mosphat</strong><em>Luxury Apartment</em></span>`}</a><div class="header-actions masthead-actions"><a class="icon-btn" href="${pageUrl("wishlist.html")}" aria-label="Wishlist">♡<span class="count-dot" data-wishlist-count hidden>0</span></a><a class="masthead-account" href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a></div></div>
  <nav class="main-nav masthead-nav" aria-label="Main navigation"><div class="container">${links}</div></nav>
  <nav class="container mobile-nav masthead-mobile-nav" data-mobile-nav aria-label="Mobile navigation">${links}<a href="${pageUrl("wishlist.html")}">Wishlist</a><a href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>${d.loggedIn?`<a href="${pageUrl("my-bookings.html")}">My bookings</a>`:""}<a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp ${escapeHtml(CONFIG.phone)}</a></nav>`;
 wireMenu(el);}
