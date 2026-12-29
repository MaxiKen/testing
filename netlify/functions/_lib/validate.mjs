/* Server-side validation, from the same rules the browser uses.

   shared/validation.mjs is the single definition; this module is the short path
   the functions import, so a future change of location does not touch sixteen
   files. Nothing secret is in either file — the server still owns every rule
   that depends on data (price, availability, ownership). */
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
