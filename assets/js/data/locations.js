/* Live locations derived automatically from Neon Postgres apartments
   (falls back to /api/locations if populated). */
function normalizeMediaUrl(src) {
  if (!src) return "";
  const s = String(src).trim();
  if (s.startsWith("uploads/")) return `/api/media?key=${encodeURIComponent(s)}`;
  return s;
}

function slugify(str) {
  return String(str || "location")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function fetchLocations() {
  try {
    const res = await fetch("/api/apartments", { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    const rows = Array.isArray(data.apartments) ? data.apartments : [];
    const map = new Map();
    for (const row of rows) {
      const name = String(row.location || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        const extra = row.data && typeof row.data === "object" ? row.data : {};
        const firstImg = Array.isArray(extra.images) && extra.images[0]
          ? normalizeMediaUrl(typeof extra.images[0] === "string" ? extra.images[0] : extra.images[0].src)
          : "";
        map.set(key, {
          id: slugify(name),
          slug: slugify(name),
          name,
          city: extra.city || "Abuja",
          state: extra.state || "FCT",
          country: extra.country || "Nigeria",
          description: extra.neighbourhoodDescription || "",
          image: firstImg || "",
          mapsUrl: extra.lat != null && extra.lng != null && extra.lat !== "" && extra.lng !== ""
            ? `https://www.google.com/maps/search/?api=1&query=${extra.lat},${extra.lng}`
            : "",
        });
      }
    }
    for (const row of rows) {
      const extra = row.data && typeof row.data === "object" ? row.data : {};
      const entry = map.get(String(row.location || "").trim().toLowerCase());
      if (!entry || entry.mapsUrl) continue;
      if (extra.lat != null && extra.lng != null && extra.lat !== "" && extra.lng !== "") {
        entry.mapsUrl = `https://www.google.com/maps/search/?api=1&query=${extra.lat},${extra.lng}`;
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export const LOCATIONS = await fetchLocations();
