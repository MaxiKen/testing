/* Form validation for the browser.

   The rules themselves live in /shared/validation.mjs, which the Netlify
   functions import too — one answer to "what is a valid email / phone / stay",
   instead of a client regex and a server regex that drift apart. This file adds
   only what is browser-specific: the "required" check and the markup update for
   an error message.

   Note what is *not* here: minimum stay, price, availability and "is this night
   free" stay on the server, because they depend on data the browser must not be
   trusted with. */
export {
  LIMITS,
  isEmail,
  isPhone,
  isName,
  isNotes,
  isISODate,
  isReference,
  isGuestCount,
  normalizeEmail,
  normalizePhone,
  phoneDigits,
  parsePhoneNumber,
  PHONE_COUNTRIES,
  countryByIso,
  countryByDial,
  countryByName,
  phoneExample,
  GOV_ID_TYPES,
  GOV_ID_KEYS,
  validateGovId,
  normalizeGovId,
  isGovId,
  nightsBetween,
  checkStay,
} from "../../../shared/validation.mjs";

export const isRequired = value => String(value ?? "").trim().length > 0;

/* Mark a .field wrapper invalid and show its .field-error message. Also sets
   aria-invalid and points the input at the message, so a screen reader announces
   the reason instead of just "invalid". */
export function setFieldError(input, message = "") {
  const field = input.closest(".field");
  if (!field) return !message;
  field.classList.toggle("invalid", Boolean(message));
  const err = field.querySelector(".field-error");
  if (err) {
    if (message) {
      if (!err.id) err.id = `${input.id || input.name || "field"}-error`;
      err.textContent = message;
      input.setAttribute("aria-describedby", err.id);
    } else {
      err.textContent = "";
      input.removeAttribute("aria-describedby");
    }
  }
  input.setAttribute("aria-invalid", message ? "true" : "false");
  return !message;
}
