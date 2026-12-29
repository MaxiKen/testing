/* International phone + government-ID inputs, shared by registration,
   edit-profile and the booking form.
 *
 * Phone: a country selector covering every country (name + dial code) next
 * to the number box. The guest types the number the way they dial it —
 * including the trunk 0, e.g. Nigerian 0810 034 6220 — and readPhone()
 * runs the shared parser (shared/validation.mjs, also used by the server)
 * to produce E.164. A live hint under the box shows the normalised number
 * the moment it's valid, so there are no surprises server-side.
 *
 * Government ID: three radio choices (NIN, voter's card, passport) — pick
 * ONE — with a sample hint that updates for the choice, format-checked with
 * the same shared validator the server uses. */

import {
  GOV_ID_KEYS,
  GOV_ID_TYPES,
  PHONE_COUNTRIES,
  countryByDial,
  countryByIso,
  countryByName,
  parsePhoneNumber,
  phoneExample,
  validateGovId,
} from "../utils/validators.js";

const DEFAULT_ISO = "NG";

/* Full country list, Nigeria first, then alphabetical. Each option is
   "Name (+code)". */
export function populateCountryOptions(select, { preferredIso = DEFAULT_ISO } = {}) {
  if (!select) return null;
  const preferred = countryByIso(preferredIso) || countryByIso(DEFAULT_ISO);
  const Nigeria = PHONE_COUNTRIES.find(c => c[1] === "NG");
  const rest = PHONE_COUNTRIES.filter(c => c[1] !== "NG");
  const put = (entry) => {
    const option = document.createElement("option");
    option.value = entry[1];
    option.textContent = `${entry[0]} (+${entry[2]})`;
    option.dataset.dial = entry[2];
    option.dataset.name = entry[0];
    select.appendChild(option);
  };
  select.replaceChildren();
  put(Nigeria);
  rest.forEach(put);
  select.value = preferred[1];
  return preferred;
}

export function setCountrySelection(select, entry) {
  if (!select || !entry) return;
  select.value = entry[1];
}

export function selectedCountry(select) {
  if (!select) return countryByIso(DEFAULT_ISO);
  return countryByIso(select.value) || countryByIso(DEFAULT_ISO);
}

function dialPrefix(select) {
  const entry = selectedCountry(select);
  return entry ? `+${entry[2]}` : "+234";
}

/* Wire a country <select> + number <input> pair: keeps the dial prefix
   visible, updates the example hint, and re-checks the normalisation hint.
   onChange(selEntry) fires whenever the country changes. */
export function initPhoneInput({ select, input, hint, onChange } = {}) {
  const entry = populateCountryOptions(select);
  const refresh = () => {
    if (input) input.placeholder = entry && phoneExample(entry);
    if (hint) hint.textContent = "";
    if (onChange) onChange(entry);
  };
  if (select) {
    select.addEventListener("change", () => {
      const next = selectedCountry(select);
      if (input) input.placeholder = phoneExample(next);
      if (hint) hint.textContent = "";
      if (onChange) onChange(next);
    });
  }
  if (input) {
    input.addEventListener("input", () => {
      if (hint) hint.textContent = "";
    });
  }
  refresh();
  return entry;
}

/* Parse whatever the guest typed, against the selected country. */
export function readPhone(select, input) {
  const entry = selectedCountry(select);
  const raw = input ? input.value : "";
  const parsed = parsePhoneNumber(raw, entry ? { iso: entry[1] } : {});
  return { ...parsed, countryName: entry ? entry[0] : "Nigeria", dialCode: entry ? `+${entry[2]}` : "+234" };
}

/* Prefill from a stored E.164 number (+234810…) or a profile country name. */
export function prefillPhone(select, input, { phone = "", country = "" } = {}) {
  const byName = countryByName(country);
  let entry = byName || countryByIso(DEFAULT_ISO);
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits) {
    const parsed = parsePhoneNumber(`+${digits}`);
    if (parsed.country) entry = parsed.country;
  }
  if (select) setCountrySelection(select, entry);
  if (input) {
    const parsed = parsePhoneNumber(phone, entry ? { iso: entry[1] } : {});
    input.value = parsed.valid ? parsed.national : String(phone || "");
    if (parsed.valid && entry) input.placeholder = phoneExample(entry);
  }
  return entry;
}

/* Government ID: three radios + one field. The hint always shows what the
   guest is expected to type for the chosen document. */
export function initGovId({ radios = [], input, hint, onChange } = {}) {
  const current = () => radios.find(r => r.checked)?.value || "";
  const refresh = () => {
    const type = current();
    const meta = GOV_ID_TYPES[type];
    if (input) {
      input.placeholder = meta ? meta.placeholder : "Pick one ID type above first";
      input.disabled = !type;
    }
    if (hint) hint.textContent = meta ? meta.hint : "Choose one ID — NIN, voter's card or passport. We'll only check its format.";
    if (onChange) onChange(type);
  };
  radios.forEach(r => r.addEventListener("change", refresh));
  refresh();
  return current;
}

export function readGovId(radios, input) {
  const type = radios.find(r => r.checked)?.value || "";
  const value = input ? input.value : "";
  const checked = validateGovId(type, value);
  return { type, value, ...checked };
}

export function prefillGovId(radios, input, { idType = "", idNumber = "" } = {}) {
  if (idType && GOV_ID_KEYS.includes(idType)) {
    radios.forEach(r => { r.checked = r.value === idType; });
    if (input) {
      input.disabled = false;
      input.value = idNumber || "";
    }
  }
}
