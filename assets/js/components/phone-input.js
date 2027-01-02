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

/* Government ID: one compact dropdown (NIN / voter's card / passport) beside
   the number field. The hint always shows what the guest is expected to type
   for the chosen document. */
export function initGovId({ select, input, hint, onChange } = {}) {
  const current = () => select?.value || "";
  const refresh = () => {
    const type = current();
    const meta = GOV_ID_TYPES[type];
    if (input) input.placeholder = meta ? meta.placeholder : "ID number";
    if (hint) hint.textContent = meta ? meta.hint : "";
    if (onChange) onChange(type);
  };
  select?.addEventListener("change", refresh);
  refresh();
  return current;
}

export function readGovId(select, input) {
  const type = select?.value || "";
  const value = input ? input.value : "";
  const checked = validateGovId(type, value);
  return { type, value, ...checked };
}

/* Notification channel picker: compact pills (WhatsApp / SMS / Email) with a
   one-line hint that explains the trade-off. WhatsApp is recommended: it is
   where codes and booking updates arrive instantly and it costs the least. SMS
   is the fallback for a number that is not on WhatsApp, and email can be
   filtered into spam. The admin-chosen default (Site Settings → Booking
   messages) pre-selects until the guest touches the pills themselves. */
export const CHANNEL_HINTS = {
  whatsapp: "Recommended — codes and booking updates arrive instantly on WhatsApp.",
  sms: "SMS reaches a number that isn't on WhatsApp. It costs a little more per message, and it arrives in your normal text messages.",
  email: "Heads up: email can be filtered into spam or junk. If a code or message doesn't arrive, check there first.",
};

export function channelHintText(value) {
  return CHANNEL_HINTS[value] || CHANNEL_HINTS.whatsapp;
}

export function initChannelPills({ radios = [], hint, onChange } = {}) {
  const state = { touched: false };
  const read = () => radios.find(r => r.checked)?.value || "whatsapp";
  const refresh = () => {
    if (hint) hint.textContent = channelHintText(read());
    if (onChange) onChange(read());
  };
  const setValue = (value) => {
    /* Only select a value that a pill on this page actually offers, so a settings
       default of "sms" on a form without that pill still lands on WhatsApp. */
    const v = radios.some(r => r.value === value) ? value : "whatsapp";
    radios.forEach(r => { r.checked = r.value === v; });
    refresh();
  };
  radios.forEach(r => r.addEventListener("change", () => {
    state.touched = true;
    refresh();
  }));
  refresh();
  return {
    read,
    setValue,
    applyDefault: (value) => { if (!state.touched) setValue(value); },
    isTouched: () => state.touched,
  };
}
