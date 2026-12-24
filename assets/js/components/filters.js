import { AMENITIES, PROPERTY_TYPES } from "../data/amenities.js";
import { escapeHtml } from "../utils/helpers.js";
export const amenityCheckboxesHTML = (selected = []) =>
  Object.entries(AMENITIES).map(([id, a]) =>
    `<label class="check-row"><input type="checkbox" name="amenity" value="${id}" ${selected.includes(id) ? "checked" : ""}> ${escapeHtml(a.label)}</label>`).join("");
export const typeCheckboxesHTML = (selected = []) =>
  PROPERTY_TYPES.map(t =>
    `<label class="check-row"><input type="checkbox" name="type" value="${escapeHtml(t)}" ${selected.includes(t) ? "checked" : ""}> ${escapeHtml(t)}</label>`).join("");
