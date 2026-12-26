/* Edit the matching file in /data, not this one. */
import { loadJSON } from "../utils/load-json.js";

let data = { amenities: {}, propertyTypes: [] };
try {
  data = await loadJSON("amenities");
} catch (err) {
  console.warn("Amenities could not be loaded:", err);
}
export const AMENITIES = data?.amenities || {};
export const PROPERTY_TYPES = Array.isArray(data?.propertyTypes) ? data.propertyTypes : [];
