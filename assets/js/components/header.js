import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, basePath, escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";

function headerData(){const here=location.pathname.split("/").pop()||"index.html";const loggedIn=StorageService.isLoggedIn();const profile=StorageService.getProfile();return{here,loggedIn,accountHref:pageUrl(loggedIn?"profile.html":"login.html"),accountLabel:loggedIn?(profile?.firstName||"Profile"):"Log in",whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`};}
function wireMenu(el){
  const toggle=el.querySelector("[data-menu-toggle]");
  const mobile=el.querySelector("[data-mobile-nav]");

  const setOpen=(open,focusToggle=false)=>{
    if(!mobile||!toggle)return;
    mobile.classList.toggle("open",open);
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent=open?"✕":"☰";
    toggle.setAttribute("aria-label",open?"Close menu":"Open menu");
    if(focusToggle)toggle.focus();
  };
  const closeMenu=(focusToggle=false)=>setOpen(false,focusToggle);

  toggle?.addEventListener("click",()=>setOpen(!mobile.classList.contains("open")));

  /* Tapping any link in the menu closes it before the page loads, so the new
     page is seen from its top instead of from underneath an open menu. */
  mobile?.addEventListener("click",e=>{if(e.target.closest("a"))closeMenu();});

  /* Close on navigation (SPA or back/forward), Escape and desktop width. */
  document.addEventListener("spa:navigated",()=>closeMenu());
  window.addEventListener("popstate",()=>closeMenu());
  document.addEventListener("click",e=>{
    if(!mobile?.classList.contains("open"))return;
    if(el.contains(e.target))return;
    closeMenu();
  });
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&mobile?.classList.contains("open"))closeMenu(true);
  });
  window.addEventListener("resize",()=>{
    if(window.innerWidth>980)closeMenu();
  });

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
      <button class="menu-toggle" data-menu-toggle aria-label="Open menu" aria-expanded="false">☰</button>
    </div>
  </div>
  <nav class="container mobile-nav masthead-mobile-nav" data-mobile-nav aria-label="Mobile navigation">${links}<a href="${pageUrl("wishlist.html")}">Wishlist</a><a href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>${d.loggedIn?`<a href="${pageUrl("my-bookings.html")}">My bookings</a>`:""}<a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp ${escapeHtml(CONFIG.phone)}</a></nav>`;
 wireMenu(el);}
