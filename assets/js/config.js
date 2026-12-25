/* Merges live admin-configured settings from /api/site-settings over /data/site.json defaults. */
import { loadJSON } from "./utils/load-json.js";

const baseConfig = await loadJSON("site");

let liveSettings = {};
try {
  const res = await fetch("/api/site-settings", { cache: "no-store" });
  if (res.ok) {
    const data = await res.json();
    liveSettings = data?.settings || {};
  }
} catch {
  /* Fallback to static data/site.json when offline or unavailable */
}

const merged = { ...baseConfig };

// Override contact & location fields when set in Admin Panel
for (const key of ["businessName", "phone", "email", "whatsapp", "address", "mapsUrl", "instagramHandle"]) {
  if (typeof liveSettings[key] === "string" && liveSettings[key].trim()) {
    merged[key] = liveSettings[key].trim();
  }
}

// Keep whatsapp digits-only for valid https://wa.me/... links everywhere
if (typeof liveSettings.whatsapp === "string" && liveSettings.whatsapp.trim()) {
  let digits = liveSettings.whatsapp.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) digits = "234" + digits.slice(1);
  if (digits) merged.whatsapp = digits;
}

// Keep phoneHref aligned with admin phone number
if (typeof liveSettings.phone === "string" && liveSettings.phone.trim()) {
  const digits = liveSettings.phone.replace(/[^\d+]/g, "");
  if (digits) merged.phoneHref = digits.startsWith("+") ? digits : `+${digits}`;
}

// Keep socials.instagram aligned with admin instagramHandle / socials
if (liveSettings.socials && typeof liveSettings.socials === "object") {
  merged.socials = { ...(baseConfig.socials || {}), ...liveSettings.socials };
}
if (typeof liveSettings.instagramHandle === "string" && liveSettings.instagramHandle.trim()) {
  const handle = liveSettings.instagramHandle.trim().replace(/^@/, "");
  merged.socials = {
    ...(merged.socials || {}),
    instagram: `https://www.instagram.com/${handle}/`,
  };
}

export const CONFIG = merged;
