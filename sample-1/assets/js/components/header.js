import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, basePath, escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";

function headerData(){const here=location.pathname.split("/").pop()||"index.html";const loggedIn=StorageService.isLoggedIn();const profile=StorageService.getProfile();return{here,loggedIn,accountHref:pageUrl(loggedIn?"profile.html":"login.html"),accountLabel:loggedIn?(profile?.firstName||"Profile"):"Log in",whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`};}
function wireMenu(el){const toggle=el.querySelector("[data-menu-toggle]");const mobile=el.querySelector("[data-mobile-nav]");toggle?.addEventListener("click",()=>{const open=mobile.classList.toggle("open");toggle.setAttribute("aria-expanded",open);toggle.textContent=open?"✕":"☰";});updateWishlistCount();}
export function updateWishlistCount(){const n=StorageService.getWishlist().length;document.querySelectorAll("[data-wishlist-count]").forEach(el=>{el.textContent=n;el.hidden=n===0;});}

/* SAMPLE 1 — fixed side-navigation rail on desktop. */
export function renderHeader(el){if(!el)return;const d=headerData();
 const links=CONFIG.nav.map((n,i)=>`<a href="${n.root?homeUrl():pageUrl(n.page)}" class="${d.here===n.page?"active":""}"><span>0${i+1}</span>${n.label}</a>`).join("");
 el.className="site-header header-rail";
 el.innerHTML=`
  <div class="rail-top"><a class="logo rail-logo" href="${homeUrl()}">${CONFIG.logoImage?`<img src="${basePath()}${CONFIG.logoImage}" alt="${escapeHtml(CONFIG.businessName)} logo" height="42">`:`<span class="logo-mark" aria-hidden="true">${escapeHtml(CONFIG.logoText)}</span>`}<span><strong>Mosphat</strong><small>Luxury Apartment</small></span></a><button class="menu-toggle" data-menu-toggle aria-label="Open menu" aria-expanded="false">☰</button></div>
  <p class="rail-location">⌖ Boya Street, behind Item 7<br>Mabushi, Abuja</p>
  <nav class="main-nav rail-nav" aria-label="Main navigation">${links}</nav>
  <div class="rail-contact"><span>Talk to us</span><a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp · ${escapeHtml(CONFIG.phone)}</a><a href="${escapeHtml(CONFIG.socials.instagram)}" target="_blank" rel="noopener">${escapeHtml(CONFIG.instagramHandle)}</a><a href="${escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener">Open in Google Maps ↗</a></div>
  <div class="header-actions rail-actions"><a class="icon-btn" href="${pageUrl("wishlist.html")}" aria-label="Wishlist">♡<span class="count-dot" data-wishlist-count hidden>0</span></a><a class="btn btn-outline btn-sm" href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a><a class="btn btn-accent btn-sm rail-book" href="${pageUrl("apartments.html")}">Book a stay</a></div>
  <nav class="mobile-nav rail-mobile-nav" data-mobile-nav aria-label="Mobile navigation">${CONFIG.nav.map(n=>`<a href="${n.root?homeUrl():pageUrl(n.page)}">${n.label}</a>`).join("")}<a href="${pageUrl("wishlist.html")}">Wishlist</a><a href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>${d.loggedIn?`<a href="${pageUrl("my-bookings.html")}">My bookings</a>`:""}<a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp ${escapeHtml(CONFIG.phone)}</a></nav>`;
 wireMenu(el);}
