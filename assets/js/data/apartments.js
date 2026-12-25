/* Live apartments loaded from Neon Postgres via /api/apartments. */
function slugify(str) {
  return String(str || "apartment")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeMediaUrl(src) {
  if (!src) return "";
  const s = String(src).trim();
  if (s.startsWith("uploads/")) return `/api/media?key=${encodeURIComponent(s)}`;
  return s;
}

function normalizeApartment(row) {
  const extra = row.data && typeof row.data === "object" ? row.data : {};
  const title = row.title || extra.name || "Apartment";
  const rawImages = Array.isArray(extra.images) ? extra.images : [];
  const images = rawImages.map(img => {
    if (typeof img === "string") return { src: normalizeMediaUrl(img), alt: title };
    return { src: normalizeMediaUrl(img.src), alt: img.alt || title };
  }).filter(i => i.src);
  const rawVideos = Array.isArray(extra.videos) ? extra.videos : [];
  const videos = rawVideos.map(v => {
    if (typeof v === "string") return { src: normalizeMediaUrl(v), title };
    return { ...v, src: normalizeMediaUrl(v.src) };
  }).filter(v => v.src);

  return {
    id: row.id,
    slug: extra.slug || slugify(title),
    name: title,
    locationId: extra.locationId || slugify(row.location || extra.neighbourhood || ""),
    city: extra.city || "Abuja",
    state: extra.state || "FCT",
    country: extra.country || "Nigeria",
    neighbourhood: row.location || extra.neighbourhood || "",
    propertyType: extra.propertyType || "Apartment",
    address: extra.address || row.location || "",
    description: extra.description || "",
    highlights: Array.isArray(extra.highlights) ? extra.highlights : [],
    pricePerNight: Number(row.price_per_night ?? extra.pricePerNight ?? 0),
    cleaningFee: Number(extra.cleaningFee ?? 0),
    deposit: Number(extra.deposit ?? 0),
    discountPercent: Number(extra.discountPercent ?? 0),
    bedrooms: Number(row.bedrooms ?? extra.bedrooms ?? 0),
    bathrooms: Number(row.bathrooms ?? extra.bathrooms ?? 0),
    maxGuests: Number(row.max_guests ?? extra.maxGuests ?? 1),
    beds: Array.isArray(extra.beds) ? extra.beds : [],
    amenities: Array.isArray(extra.amenities) ? extra.amenities : [],
    images,
    videos,
    rating: Number(extra.rating ?? 0),
    reviewCount: Number(extra.reviewCount ?? 0),
    featured: Boolean(extra.featured),
    available: extra.available !== false,
    status: extra.available === false ? "hidden" : "active",
    verified: true,
    createdAt: row.created_at || new Date().toISOString(),
    checkInTime: extra.checkInTime || "2:00 PM",
    checkOutTime: extra.checkOutTime || "12:00 PM",
    houseRules: Array.isArray(extra.houseRules) ? extra.houseRules : [],
    blockedDates: Array.isArray(extra.blockedDates) ? extra.blockedDates : [],
    unavailableDates: Array.isArray(extra.unavailableDates) ? extra.unavailableDates : [],
    lat: extra.lat != null && extra.lat !== "" ? Number(extra.lat) : null,
    lng: extra.lng != null && extra.lng !== "" ? Number(extra.lng) : null,
  };
}

async function fetchApartments() {
  try {
    const res = await fetch("/api/apartments", { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.apartments) ? data.apartments.map(normalizeApartment) : [];
  } catch {
    return [];
  }
}

export const APARTMENTS = await fetchApartments();
