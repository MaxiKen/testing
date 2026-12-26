/* Live locations, derived from the apartments we already loaded.
   This used to make its own un-timed /api/apartments request, which meant every
   page load hit the API twice and the header, footer, search bar and page
   scripts all waited on it — a slow request left pages on their loading line.
   Deriving from APARTMENTS keeps one bounded, cached request per visit. */
import { APARTMENTS } from "./apartments.js";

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
    const first = a.images?.[0]?.src || "";
    map.set(key, {
      id: slugify(name),
      slug: slugify(name),
      name,
      city: a.city || "Abuja",
      state: a.state || "FCT",
      country: a.country || "Nigeria",
      description: "",
      image: first,
      mapsUrl: a.lat != null && a.lng != null && a.lat !== "" && a.lng !== ""
        ? `https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`
        : "",
      status: "active",
    });
  });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const LOCATIONS = buildLocations(APARTMENTS);
