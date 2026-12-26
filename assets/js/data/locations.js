/* Live locations, derived from the apartments we already loaded.
   This used to make its own un-timed /api/apartments request, so every visit hit
   the API twice and the header, footer, search bar and page scripts all waited
   on it — a slow request left pages stuck on their loading line. */
import { APARTMENTS, onApartmentsReady } from "./apartments.js";

function slugify(str) {
  return String(str || "location")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildLocations(apartments) {
  const map = new Map();
  (apartments || []).forEach(a => {
    const name = String(a.neighbourhood || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (map.has(key)) return;
    map.set(key, {
      id: slugify(name),
      slug: slugify(name),
      name,
      city: a.city || "Abuja",
      state: a.state || "FCT",
      country: a.country || "Nigeria",
      description: "",
      image: a.images?.[0]?.src || "",
      mapsUrl: a.lat != null && a.lng != null && a.lat !== "" && a.lng !== ""
        ? `https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`
        : "",
      status: "active",
    });
  });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* A live list, filled in place: services and pages that already hold this array
   see the locations as soon as the apartments arrive. */
export const LOCATIONS = [];

function rebuild() {
  const next = buildLocations(APARTMENTS);
  LOCATIONS.length = 0;
  LOCATIONS.push(...next);
}

rebuild();
onApartmentsReady(rebuild);
