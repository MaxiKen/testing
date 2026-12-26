/* Edit the matching file in /data, not this one.
   A missing or slow amenities file must not break every page that imports it,
   so the read is bounded and falls back to empty lists. */
import { loadJSON } from "../utils/load-json.js";

let data = { amenities: {}, propertyTypes: [] };
try {
  data = await Promise.race([
    loadJSON("amenities"),
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
  ]);
} catch (err) {
  console.warn("data/amenities.json unavailable — continuing with no amenities.", err);
}

export const AMENITIES = data?.amenities || {};
export const PROPERTY_TYPES = data?.propertyTypes || [];
