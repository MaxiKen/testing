/* Live locations derived automatically from Neon Postgres apartments
   (falls back to /api/locations if populated). */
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
          ? (typeof extra.images[0] === "string" ? extra.images[0] : extra.images[0].src)
          : "";
        map.set(key, {
          id: slugify(name),
          slug: slugify(name),
          name,
          city: extra.city || "Abuja",
          state: "FCT",
          country: "Nigeria",
          description: "",
          image: firstImg || "",
        });
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export const LOCATIONS = await fetchLocations();
