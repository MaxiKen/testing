import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, basePath, escapeHtml } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";
import { SessionService } from "../services/session-service.js";

/* The signed-in state comes from SessionService, i.e. from the server session
   with a cached hint while /api/me is in flight — never from a stale local
   flag alone. */
function headerData(){const here=location.pathname.split("/").pop()||"index.html";const loggedIn=SessionService.isSignedIn();return{here,loggedIn,accountHref:pageUrl(loggedIn?"profile.html":"login.html"),accountLabel:loggedIn?SessionService.displayName():"Log in",whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`};}

/* Repaint just the account bits, so a session check can correct the header
   without rebuilding it (and without closing the menu). */
export function updateAccountState(root=document){
  const signedIn=SessionService.isSignedIn();
  const label=signedIn?SessionService.displayName():"Log in";
  const href=pageUrl(signedIn?"profile.html":"login.html");
  root.querySelectorAll("[data-account-link]").forEach(el=>{el.textContent=label;el.setAttribute("href",href);});
  root.querySelectorAll("[data-my-bookings]").forEach(el=>{el.hidden=!signedIn;});
}
/* The mobile menu has exactly one open/closed state, written here and nowhere
   else, so the panel, the icon, the label and aria-expanded cannot drift apart. */
function applyMenuState(header,open){
  const toggle=header?.querySelector("[data-menu-toggle]");
  const mobile=header?.querySelector("[data-mobile-nav]");
  if(!toggle||!mobile)return false;
  mobile.classList.toggle("open",open);
  toggle.setAttribute("aria-expanded",String(open));
  toggle.textContent=open?"✕":"☰";
  toggle.setAttribute("aria-label",open?"Close menu":"Open menu");
  return true;
}

/* Collapse every open mobile menu on the page. Exported so the SPA router uses
   the same rules after a page swap instead of guessing at class names. */
export function closeMobileNav(root=document){
  root.querySelectorAll("[data-mobile-nav].open, .app-mobile-nav.open").forEach(mobile=>{
    if(!applyMenuState(mobile.closest(".site-header"),false))mobile.classList.remove("open");
  });
}

function wireMenu(el){
  const toggle=el.querySelector("[data-menu-toggle]");
  const mobile=el.querySelector("[data-mobile-nav]");
  if(!toggle||!mobile)return;

  /* The header is redrawn when live settings arrive, and redrawing must not
     leave the old header's document listeners behind (two Escape handlers, two
     outside-click handlers…). Every listener below is owned by this controller
     and revoked when the header is wired again. */
  el.__menuController?.abort();
  const owned=new AbortController();
  el.__menuController=owned;
  const opts=extra=>({...extra,signal:owned.signal});

  const isOpen=()=>mobile.classList.contains("open");
  const setOpen=(open,{focusToggle=false}={})=>{
    applyMenuState(el,open);
    if(!open&&focusToggle)toggle.focus();
  };
  applyMenuState(el,false); /* start collapsed: icon, label and aria in sync */

  toggle.addEventListener("click",()=>setOpen(!isOpen()),opts());

  /* Any tap inside the open panel collapses it. Capture phase, on the panel
     itself, so it runs before the SPA router (or a page script) sees the click,
     and it does not depend on the tap causing a navigation: same-page links,
     #anchor links, buttons and target="_blank" links all collapse it too.
     It also catches taps that miss a link's box by a few pixels — the items
     animate in with a stagger, so the hit area and the pixels are not always
     in the same place at the moment of the tap. No click leaks away. */
  mobile.addEventListener("click",()=>setOpen(false),opts({capture:true}));

  /* Every other way the menu ends up closed. */
  document.addEventListener("spa:navigated",()=>setOpen(false),opts());
  window.addEventListener("popstate",()=>setOpen(false),opts());
  window.addEventListener("hashchange",()=>setOpen(false),opts());
  /* pointerdown for instant feedback, click as the fallback for browsers
     without Pointer Events; both ignore taps inside the header. */
  const closeIfOutside=e=>{if(isOpen()&&!el.contains(e.target))setOpen(false);};
  document.addEventListener("pointerdown",closeIfOutside,opts({capture:true}));
  document.addEventListener("click",closeIfOutside,opts());
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&isOpen()){e.stopPropagation();setOpen(false,{focusToggle:true});}
  },opts());

  /* Width changes close the panel via one media-query listener instead of a
     resize handler that fires on every pixel. */
  const desktop=window.matchMedia("(min-width: 981px)");
  const onDesktopChange=()=>{if(desktop.matches)setOpen(false);};
  if(desktop.addEventListener)desktop.addEventListener("change",onDesktopChange,opts());
  else if(desktop.addListener)desktop.addListener(onDesktopChange);
  onDesktopChange();

  updateWishlistCount();
}
export function updateWishlistCount(){const n=StorageService.getWishlist().length;document.querySelectorAll("[data-wishlist-count]").forEach(el=>{el.textContent=n;el.hidden=n===0;});}

/* Single-row compact luxury header */
export function renderHeader(el){if(!el)return;const d=headerData();
 const links=CONFIG.nav.map(n=>`<a href="${n.root?homeUrl():pageUrl(n.page)}" class="${d.here===n.page?"active":""}"${d.here===n.page?' aria-current="page"':""}>${n.label}</a>`).join("");
 el.className="site-header header-compact";
 el.innerHTML=`
  <div class="container compact-header-row">
    <a class="logo compact-logo" data-no-spa href="/">${CONFIG.logoImage?`<img src="${basePath()}${CONFIG.logoImage}" alt="${escapeHtml(CONFIG.businessName)} logo" height="36">`:`<span><strong>Mosphat</strong><em>Luxury Apartment</em></span>`}</a>
    <nav class="compact-nav" aria-label="Main navigation">${links}</nav>
    <div class="header-actions compact-actions">
      <a class="icon-btn" href="${pageUrl("wishlist.html")}" aria-label="Wishlist">♡<span class="count-dot" data-wishlist-count hidden>0</span></a>
      <a class="masthead-account" data-account-link href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a>
      <button class="menu-toggle" data-menu-toggle aria-label="Open menu" aria-expanded="false" aria-controls="mobile-nav">☰</button>
    </div>
  </div>
  <nav class="container mobile-nav masthead-mobile-nav" id="mobile-nav" data-mobile-nav aria-label="Mobile navigation">${links}<a href="${pageUrl("wishlist.html")}">Wishlist</a><a data-account-link href="${d.accountHref}">${escapeHtml(d.accountLabel)}</a><a data-my-bookings href="${pageUrl("my-bookings.html")}" ${d.loggedIn?"":"hidden"}>My bookings</a><a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp ${escapeHtml(CONFIG.phone)}</a></nav>`;
 wireMenu(el);}
