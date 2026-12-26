import { APARTMENTS } from "../data/apartments.js";
import { AvailabilityService } from "./availability-service.js";
/* Data-access layer. Later, swap these bodies for fetch() API
   calls (e.g. GET /api/apartments) without touching page code. */
export const ApartmentService = {
  getAll: () => APARTMENTS.filter(a => a.status === "active"),
  getById: id => APARTMENTS.find(a => a.id === id && a.status === "active") || null,
  getBySlug: slug => APARTMENTS.find(a => a.slug === slug && a.status === "active") || null,
  /* Accepts an id, a slug, or an apartment name so a review posted against any
     of them still lands on the right apartment. */
  resolve(ref) {
    const key = String(ref || "").trim();
    if (!key) return null;
    const lower = key.toLowerCase();
    return APARTMENTS.find(a => a.id === key)
      || APARTMENTS.find(a => a.slug === key)
      || APARTMENTS.find(a => String(a.name || "").toLowerCase() === lower)
      || null;
  },
  getFeatured: () => ApartmentService.getAll().filter(a => a.featured),
  getByLocation: locationId => ApartmentService.getAll().filter(a => a.locationId === locationId),
  priceRange() {
    const prices = this.getAll().map(a => a.pricePerNight);
    return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : { min: 0, max: 0 };
  },
  search(f = {}) {
    let list = this.getAll();
    const q = (f.query || "").trim().toLowerCase();
    if (q) list = list.filter(a => [a.name, a.city, a.state, a.neighbourhood, a.propertyType]
      .join(" ").toLowerCase().includes(q));
    if (f.locationId) list = list.filter(a => a.locationId === f.locationId);
    if (f.city) list = list.filter(a => a.city === f.city);
    if (f.state) list = list.filter(a => a.state === f.state);
    if (f.neighbourhood) list = list.filter(a => a.neighbourhood === f.neighbourhood);
    if (f.minPrice != null && f.minPrice !== "") list = list.filter(a => a.pricePerNight >= +f.minPrice);
    if (f.maxPrice != null && f.maxPrice !== "") list = list.filter(a => a.pricePerNight <= +f.maxPrice);
    if (f.types?.length) list = list.filter(a => f.types.includes(a.propertyType));
    if (f.bedrooms?.length) list = list.filter(a => f.bedrooms.some(v => v >= 4 ? a.bedrooms >= 4 : a.bedrooms === v));
    if (f.bathrooms) list = list.filter(a => a.bathrooms >= +f.bathrooms);
    if (f.guests) list = list.filter(a => a.maxGuests >= +f.guests);
    if (f.amenities?.length) list = list.filter(a => f.amenities.every(id => a.amenities.includes(id)));
    if (f.featured) list = list.filter(a => a.featured);
    if (f.verified) list = list.filter(a => a.verified);
    if (f.familyFriendly) list = list.filter(a => a.familyFriendly);
    if (f.petFriendly) list = list.filter(a => a.petFriendly);
    if (f.specialOffer) list = list.filter(a => a.specialOffer);
    if (f.checkIn && f.checkOut) list = list.filter(a => AvailabilityService.check(a, f.checkIn, f.checkOut).available);
    const sorters = {
      recommended: (a, b) => (b.featured - a.featured) || ((b.rating || 0) - (a.rating || 0)),
      "price-low": (a, b) => a.pricePerNight - b.pricePerNight,
      "price-high": (a, b) => b.pricePerNight - a.pricePerNight,
      rating: (a, b) => (b.rating || 0) - (a.rating || 0),
      reviews: (a, b) => (b.reviewCount || 0) - (a.reviewCount || 0),
      newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    };
    return [...list].sort(sorters[f.sort] || sorters.recommended);
  },
  similar(apartment, count = 3) {
    return this.getAll().filter(a => a.id !== apartment.id)
      .map(a => ({ a, score: (a.locationId === apartment.locationId ? 3 : 0)
        + (a.propertyType === apartment.propertyType ? 2 : 0)
        + (Math.abs(a.maxGuests - apartment.maxGuests) <= 2 ? 1 : 0)
        + (Math.abs(a.pricePerNight - apartment.pricePerNight) / apartment.pricePerNight < .5 ? 1 : 0) }))
      .sort((x, y) => y.score - x.score).slice(0, count).map(x => x.a);
  },
  /* Price breakdown. Fees come from the apartment + CONFIG only. */
  quote(apartment, nights) {
    const subtotal = apartment.pricePerNight * nights;
    const discount = Math.round(subtotal * (apartment.discountPercent || 0) / 100);
    const cleaning = nights ? (apartment.cleaningFee || 0) : 0;
    return { nights, nightly: apartment.pricePerNight, subtotal, discount, cleaning,
             deposit: apartment.deposit || 0,
             total: subtotal - discount + cleaning };
  }
};
