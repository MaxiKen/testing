/* Site configuration: /data/site.json defaults, with the owner's live Admin
   Panel settings merged over them when they arrive.

   Two rules, both learned the hard way:

   1. Loading this module must never wait on the API. It used to `await
      fetch("/api/site-settings")` at the top level, so a slow or hanging API
      stopped the header, the footer and every page that imports CONFIG from
      rendering at all — the whole site looked dead. Now CONFIG exists the
      moment this file is evaluated (static defaults, 3s ceiling), and live
      settings are layered on top as soon as they resolve.

   2. Live settings still win. Anyone who wants to re-render after they land can
      await `siteSettingsReady` or subscribe with `onSettingsChanged()`. */
import { loadJSON } from "./utils/load-json.js";
import { fetchJSON } from "./utils/net.js";
import { readCache, writeCache } from "./services/cache-service.js";

/* Used only if data/site.json cannot be read, so the site always has a usable
   name, phone number and nav instead of crashing on a missing file. */
const FALLBACK = {
  businessName: "Mosphat Luxury Apartment",
  logoText: "M",
  logoImage: "",
  tagline: "Luxury shortlet stays in Mabushi, Abuja.",
  phone: "0810 007 2678",
  phoneHref: "+2348100072678",
  email: "hello@mosphatluxuryapartment.com",
  whatsapp: "2348100072678",
  whatsappMessage: "Hello Mosphat Luxury Apartment, I would like to ask about an apartment in Mabushi.",
  address: "Boya Street, behind Item 7, Mabushi, Abuja, FCT, Nigeria",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Boya+Street%2C+behind+Item+7%2C+Mabushi%2C+Abuja%2C+Nigeria",
  instagramHandle: "@mosphatluxuryapartment",
  socials: { instagram: "https://www.instagram.com/mosphatluxuryapartment/", facebook: "", x: "", tiktok: "" },
  currency: "NGN",
  currencySymbol: "₦",
  locale: "en-NG",
  country: "Nigeria",
  pageSize: 9,
  defaultGuests: 2,
  nav: [],
};

/* Static file on the same origin, but bound it anyway: a slow CDN response for
   a 2 KB JSON file must not hold up the render. */
let baseConfig = FALLBACK;
try {
  baseConfig = await Promise.race([
    loadJSON("site"),
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
  ]);
} catch (err) {
  console.warn("data/site.json unavailable — using built-in defaults.", err);
}

const CONTACT_KEYS = ["businessName", "phone", "email", "whatsapp", "address", "mapsUrl", "instagramHandle"];

/* CONFIG is a single object that is updated in place, so modules that captured
   it (header, footer, booking…) always read the freshest values. */
export const CONFIG = { ...baseConfig };

function applySettings(settings) {
  if (!settings || typeof settings !== "object") return;
  for (const key of CONTACT_KEYS) {
    if (typeof settings[key] === "string" && settings[key].trim()) {
      CONFIG[key] = settings[key].trim();
    }
  }

  /* Digits only, for valid https://wa.me/... links everywhere. */
  if (typeof settings.whatsapp === "string" && settings.whatsapp.trim()) {
    let digits = settings.whatsapp.replace(/\D/g, "");
    if (digits.startsWith("0") && digits.length === 11) digits = "234" + digits.slice(1);
    if (digits) CONFIG.whatsapp = digits;
  }

  /* phoneHref follows the admin phone number. */
  if (typeof settings.phone === "string" && settings.phone.trim()) {
    const digits = settings.phone.replace(/[^\d+]/g, "");
    if (digits) CONFIG.phoneHref = digits.startsWith("+") ? digits : `+${digits}`;
  }

  if (settings.socials && typeof settings.socials === "object") {
    CONFIG.socials = { ...(CONFIG.socials || {}), ...settings.socials };
  }
  if (typeof settings.instagramHandle === "string" && settings.instagramHandle.trim()) {
    const handle = settings.instagramHandle.trim().replace(/^@/, "");
    CONFIG.socials = { ...(CONFIG.socials || {}), instagram: `https://www.instagram.com/${handle}/` };
  }

  /* Extras the app reads elsewhere. */
  for (const key of ["currency", "currencySymbol", "locale", "pageSize", "defaultGuests", "booking", "heroImages", "colors", "promo"]) {
    if (settings[key] != null) CONFIG[key] = settings[key];
  }
  /* Nav is rendered with .map(); a malformed value would blank the header. */
  if (Array.isArray(settings.nav) && settings.nav.length) CONFIG.nav = settings.nav;
}

let cachedSettings = null;
const listeners = new Set();

/* Subscribe to "live settings changed". Returns an unsubscribe function. */
export function onSettingsChanged(fn) {
  listeners.add(fn);
  if (cachedSettings) { try { fn(CONFIG, cachedSettings); } catch (err) { console.warn(err); } }
  return () => listeners.delete(fn);
}

/* The owner's last known settings, applied before the request is made.

   Without this, a returning visitor on a slow connection sees the static
   defaults (the old phone number, no promo, default colours) until the request
   lands — and if it never lands, they keep the wrong contact details for the
   whole visit. With it, the page is correct in the first paint and the request
   only confirms or corrects it. */
const savedSettings = readCache("site-settings", { maxAge: 7 * 24 * 60 * 60 * 1000 });
if (savedSettings && savedSettings.data && typeof savedSettings.data === "object") {
  cachedSettings = savedSettings.data;
  applySettings(cachedSettings);
  applyColors(cachedSettings);
}

/* Resolves to { ok, settings, error }. Never rejects and never blocks a render:
   the caller decides what to do when live settings are unavailable. */
export const siteSettingsReady = fetchJSON("/api/site-settings", { timeout: 4000, retry: 1 })
  .then(data => {
    const settings = data?.settings || {};
    cachedSettings = settings;
    applySettings(settings);
    writeCache("site-settings", settings);
    listeners.forEach(fn => { try { fn(CONFIG, settings); } catch (err) { console.warn(err); } });
    return { ok: true, settings, error: null };
  })
  .catch(error => ({ ok: false, settings: cachedSettings || {}, error }));

/* The raw live settings (colours, hero images, promo…), once known. */
export function liveSettings() {
  return cachedSettings;
}

/* Admin Panel colours are applied to the document root, not to CONFIG. */
export function applyColors(settings = cachedSettings) {
  const colors = settings?.colors;
  if (!colors || typeof colors !== "object") return;
  const root = document.documentElement;
  const map = { primary: "--color-primary", primaryDark: "--color-primary-dark", accent: "--color-accent", bg: "--color-bg", text: "--color-text" };
  for (const [key, variable] of Object.entries(map)) {
    if (colors[key]) root.style.setProperty(variable, colors[key]);
  }
}
