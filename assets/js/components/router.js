/* Lightweight vanilla JS soft-navigation router.
   Keeps every page as a real full HTML document for SEO & social previews,
   while swapping <main> and metadata without a full browser reload. */
import { qs, qsa } from "../utils/helpers.js";
import { CONFIG } from "../config.js";
import { initSearchForms } from "./search.js";
import { toast } from "./notifications.js";

let navSeq = 0;
let currentAbort = null;

/* Every navigation gets a fresh AbortController. Page scripts attach their
   document-level listeners with `{ signal: pageSignal() }`, so the previous
   page's listeners are removed instead of piling up as the visitor browses. */
let navListenerController = new AbortController();

export function beginNavigation() {
  try { navListenerController.abort(); } catch {}
  navListenerController = new AbortController();
  window.MOSPHAT_NAV = { signal: navListenerController.signal, at: Date.now() };
  return window.MOSPHAT_NAV.signal;
}

export function pageSignal() {
  return window.MOSPHAT_NAV?.signal;
}

beginNavigation();

function isInternalHtmlLink(a) {
  if (!a || a.tagName !== "A") return false;
  if (a.hasAttribute("download") || a.hasAttribute("data-no-spa")) return false;
  if (a.target && a.target !== "_self") return false;
  const href = a.getAttribute("href");
  if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(href)) return false;

  let url;
  try {
    url = new URL(a.href, location.href);
  } catch {
    return false;
  }

  if (url.origin !== location.origin) return false;
  if (url.pathname.endsWith(".pdf") || /\.(jpg|jpeg|png|gif|webp|svg|zip|mp4|webm)$/i.test(url.pathname)) return false;
  return true;
}

async function fetchPageHtml(url, signal) {
  // Always fetch fresh HTML (no in-memory reuse) so SPA navigation
  // can never show a stale copy after a deploy. Same file as direct load.
  const res = await fetch(url.href, { signal, credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) throw new Error("Not HTML");
  return await res.text();
}

export function prefetchUrl(rawHref) {
  // Warm the service-worker / HTTP cache only; navigation always re-fetches.
  try {
    const url = new URL(rawHref, location.href);
    if (url.origin !== location.origin) return;
    fetch(url.href, { credentials: "same-origin" }).catch(() => {});
  } catch {}
}

function syncMeta(newDoc) {
  document.title = newDoc.title;

  const selectors = [
    'meta[name="description"]',
    'link[rel="canonical"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
    'meta[property="og:url"]',
    'meta[property="og:type"]',
    'meta[property="og:image"]',
    'meta[name="twitter:title"]',
    'meta[name="twitter:description"]',
    'meta[name="twitter:image"]',
  ];

  selectors.forEach(sel => {
    const incoming = newDoc.head.querySelector(sel);
    const existing = document.head.querySelector(sel);
    if (incoming && existing) {
      if (existing.tagName === "LINK") existing.href = incoming.href;
      else existing.content = incoming.content;
    } else if (incoming && !existing) {
      document.head.appendChild(incoming.cloneNode(true));
    }
  });
}

function updateActiveNavLinks(pathname) {
  const pageName = pathname.split("/").pop() || "index.html";
  qsa("#site-header a[href]").forEach(a => {
    try {
      const aUrl = new URL(a.href, location.href);
      const aName = aUrl.pathname.split("/").pop() || "index.html";
      const isActive = aName === pageName;
      a.classList.toggle("active", isActive);
      if (isActive) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    } catch {}
  });
}

function rebindMainHooks(main) {
  initSearchForms();

  qsa("[data-config-phone]", main).forEach(el => { el.textContent = CONFIG.phone; el.href = `tel:${CONFIG.phoneHref}`; });
  qsa("[data-config-whatsapp]", main).forEach(el => { el.textContent = `Chat on WhatsApp — ${CONFIG.phone}`; el.href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`; });
  qsa("[data-config-email]", main).forEach(el => { el.textContent = CONFIG.email; el.href = `mailto:${CONFIG.email}`; });
  qsa("[data-config-address]", main).forEach(el => { el.textContent = CONFIG.address; });
  qsa("[data-config-instagram]", main).forEach(el => { el.textContent = CONFIG.instagramHandle; el.href = CONFIG.socials.instagram; });
  qsa("[data-config-maps]", main).forEach(el => { el.href = CONFIG.mapsUrl; });

  qsa("[data-newsletter]", main).forEach(form => form.addEventListener("submit", e => {
    e.preventDefault();
    toast("Thanks for joining! We'll keep you updated with new stays and offers.");
    form.reset();
  }));

  qsa(".accordion-item", main).forEach(item => {
    const btn = item.querySelector(".accordion-btn");
    btn?.addEventListener("click", () => {
      const open = item.classList.toggle("open");
      btn.setAttribute("aria-expanded", open);
    });
  });
}

function normalizeRelativeUrls(main, targetUrl) {
  const base = targetUrl.href;
  main.querySelectorAll("a[href], img[src], source[src], video[poster]").forEach(el => {
    const attr = el.hasAttribute("href") ? "href" : el.hasAttribute("src") ? "src" : "poster";
    const val = el.getAttribute(attr);
    if (!val || val.startsWith("#") || /^(mailto:|tel:|javascript:|data:|https?:|\/\/)/i.test(val)) return;
    try {
      el.setAttribute(attr, new URL(val, base).href);
    } catch {}
  });
}

function loadPageScript(newDoc, targetUrl, seq) {
  const scripts = [...newDoc.querySelectorAll('script[type="module"][src]')];
  const pageScript = scripts.find(s => /assets\/js\/pages\/.+\.js/.test(s.getAttribute("src") || ""));
  if (!pageScript) return;
  try {
    const absUrl = new URL(pageScript.getAttribute("src"), targetUrl.href);
    absUrl.searchParams.set("spa", String(seq));
    import(absUrl.href).catch(err => console.warn("Page script load failed:", err));
  } catch {}
}

async function performNavigation(url, { push = true } = {}) {
  if (currentAbort) currentAbort.abort();
  currentAbort = new AbortController();
  const seq = ++navSeq;

  try {
    const html = await fetchPageHtml(url, currentAbort.signal);
    if (seq !== navSeq) return;

    const parser = new DOMParser();
    const newDoc = parser.parseFromString(html, "text/html");
    const newMain = newDoc.querySelector("main");
    const curMain = qs("main");
    if (!newMain || !curMain) {
      location.assign(url.href);
      return;
    }

    normalizeRelativeUrls(newMain, url);

    const applySwap = () => {
      beginNavigation();
      syncMeta(newDoc);
      const wasScrolled = document.body.classList.contains("is-scrolled");
      document.body.className = newDoc.body.className || document.body.className;
      if (wasScrolled) document.body.classList.add("is-scrolled");
      curMain.replaceWith(newMain);
      if (push) history.pushState({ spaUrl: url.href }, "", url.href);
      updateActiveNavLinks(url.pathname);
      rebindMainHooks(newMain);
      loadPageScript(newDoc, url, seq);

      // Remove page-scoped fixed bars (e.g. apartment mobile booking bar)
      qsa(".mobile-booking-bar").forEach(el => el.remove());
      document.body.classList.remove("has-mobile-bar");

      // Close mobile nav menu if open
      qsa(".masthead-nav.open, .app-mobile-nav.open").forEach(el => el.classList.remove("open"));

      if (url.hash) {
        const target = document.getElementById(url.hash.slice(1));
        if (target) target.scrollIntoView({ behavior: "auto" });
        else window.scrollTo(0, 0);
      } else {
        window.scrollTo(0, 0);
      }

      document.dispatchEvent(new CustomEvent("spa:navigated", { detail: { url: url.href } }));
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !reduced) {
      document.startViewTransition(applySwap);
    } else {
      applySwap();
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    location.assign(url.href);
  }
}

export function initRouter() {
  if (window.__spaRouterInit) return;
  window.__spaRouterInit = true;

  history.replaceState({ spaUrl: location.href }, "", location.href);

  document.addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a");
    if (!isInternalHtmlLink(a)) return;
    const url = new URL(a.href, location.href);
    if (url.pathname === location.pathname && url.search === location.search) {
      if (url.hash) return; // let browser scroll to anchor
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    e.preventDefault();
    performNavigation(url, { push: true });
  });

  document.addEventListener("pointerenter", e => {
    const a = e.target.closest?.("a");
    if (isInternalHtmlLink(a)) prefetchUrl(a.href);
  }, true);

  document.addEventListener("focusin", e => {
    const a = e.target.closest?.("a");
    if (isInternalHtmlLink(a)) prefetchUrl(a.href);
  });

  window.addEventListener("popstate", () => {
    const url = new URL(location.href);
    performNavigation(url, { push: false });
  });
}
