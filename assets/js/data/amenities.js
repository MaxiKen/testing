/* Edit the matching file in /data, not this one. */
import { loadJSON } from "../utils/load-json.js";
const data = await loadJSON("amenities");
export const AMENITIES = data.amenities;
export const PROPERTY_TYPES = data.propertyTypes;
