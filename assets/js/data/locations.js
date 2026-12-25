/* Live locations loaded from Neon Postgres via /api/locations. */
function slugify(str) {
  return String(str || "location")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeLocation(row) {
  return {
    id: row.id,
    slug: slugify(row.name),
    name: row.name,
    city: row.city || "Abuja",
    state: "FCT",
    country: "Nigeria",
    description: row.description || "",
    image: row.image || "",
  };
}

async function fetchLocations() {
  try {
    const res = await fetch("/api/locations", { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.locations) ? data.locations.map(normalizeLocation) : [];
  } catch {
    return [];
  }
}

export const LOCATIONS = await fetchLocations();
