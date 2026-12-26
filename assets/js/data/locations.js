/* Locations, derived from the apartments that are already loaded.

   This module used to fetch /api/apartments a second time — unhurried and
   unbounded — while app.js waited on it. That duplicate request is what froze
   the header, the footer and the apartment page whenever the API was slow.
   Locations are a pure function of the apartment list, so they are derived
   from it here instead: one request for the whole site. */
import { APARTMENTS, apartmentsReady, onApartmentsChanged } from "./apartments.js";

function slugify(str) {
  return String(str || "location")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/* The live list, mutated in place like APARTMENTS. */
export const LOCATIONS = [];

const changeListeners = new Set();
export function onLocationsChanged(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

function derive() {
  const map = new Map();
  for (const apartment of APARTMENTS) {
    const name = String(apartment.neighbourhood || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (map.has(key)) continue;
    map.set(key, {
      id: slugify(name),
      slug: slugify(name),
      name,
      neighbourhood: name,
      city: apartment.city || "Abuja",
      state: apartment.state || "FCT",
      country: apartment.country || "Nigeria",
      description: "",
      image: apartment.images?.[0]?.src || "",
      /* LocationService only lists bookable ("active") locations; without this
         the footer list and the search suggestions were always empty. */
      status: "active",
    });
  }
  const next = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  LOCATIONS.length = 0;
  LOCATIONS.push(...next);
  changeListeners.forEach(fn => { try { fn(LOCATIONS); } catch (err) { console.warn(err); } });
  return LOCATIONS;
}

/* Derived now (often empty), again whenever the apartment list changes, and
   once more when the first load settles. */
onApartmentsChanged(derive);
derive();

export const locationsReady = apartmentsReady.then(derive);
