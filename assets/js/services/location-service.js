import { LOCATIONS } from "../data/locations.js";
import { ApartmentService } from "./apartment-service.js";
export const LocationService = {
  getAll: () => LOCATIONS.filter(l => l.status === "active"),
  getById: id => LOCATIONS.find(l => l.id === id) || null,
  getBySlug: slug => LOCATIONS.find(l => l.slug === slug) || null,
  apartmentCount: id => ApartmentService.getByLocation(id).length,
  /* Only locations guests can actually book in. */
  getBookable() {
    return this.getAll().map(l => ({ ...l, apartmentCount: this.apartmentCount(l.id) }))
      .filter(l => l.apartmentCount > 0);
  },
  /* Autocomplete suggestions across neighbourhoods, cities, states. */
  suggestions() {
    const seen = new Map();
    const add = (label, sub) => { if (label && !seen.has(label.toLowerCase())) seen.set(label.toLowerCase(), { label, sub }); };
    this.getBookable().forEach(l => {
      add(l.neighbourhood, `${l.city}, ${l.state}`);
      add(l.name, `${l.city}, ${l.state}`);
      add(l.city, l.state);
      add(l.state, l.country);
    });
    ApartmentService.getAll().forEach(a => add(a.neighbourhood, `${a.city}, ${a.state}`));
    return [...seen.values()];
  }
};
