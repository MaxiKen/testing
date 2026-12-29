/* Validation rules, in one place, used by the browser and by the functions.

   There used to be three answers to "what is a valid email": one in the client
   validators, one in bookings.mjs, one in newsletter.mjs. They disagreed at the
   edges, which is how a form accepts an address the server then rejects.

   This file is plain ES module code with no dependencies and no secrets, so both
   sides can import it: the browser from /shared/validation.mjs, the functions
   through netlify/functions/_lib/validate.mjs. It is the only definition.

   Rules here are about *shape* (is this an email? is this a date?). Business
   rules — minimum stay, price, availability — stay on the server, because they
   depend on data the browser must not be trusted with. */

/* ---------- limits (shared so the browser can warn before the server refuses) ---------- */
export const LIMITS = {
  nameMin: 2,
  nameMax: 120,
  emailMax: 254,
  phoneMinDigits: 10,
  phoneMaxDigits: 15,
  notesMax: 1000,
  reviewMax: 2000,
  referenceLength: 6,
  maxNights: 90,
  guestsMax: 30,
};

/* ---------- email ---------- */
/* Deliberately simple and strict-ish: something@something.tld, no spaces, no
   two dots in the domain. The server is still the authority; this only stops the
   obvious typos before a round trip. */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export const isEmail = value => {
  const email = String(value ?? "").trim();
  return email.length > 0 && email.length <= LIMITS.emailMax && EMAIL_RE.test(email);
};

export const normalizeEmail = value => String(value ?? "").trim().toLowerCase();

/* ---------- phone: every country, one normalisation rule ---------- */
/* Guests type numbers the way they dial them: 0810 034 6220 in Nigeria —
   leading trunk 0 included — or +234 810 034 6220, or just the national part
   after picking their country. parsePhoneNumber() accepts all three shapes
   for every country: it recognises an explicit +/00 international prefix,
   strips the trunk 0 where the country uses one (Nigeria, Ghana, UK…),
   keeps it where the 0 is part of the number (Italy), and always returns
   +<dial><national> E.164. The browser country selector and the server
   share this one function, so a number the form accepts is the number the
   booking stores and WhatsApp can reach. */
export const phoneDigits = value => String(value ?? "").replace(/\D/g, "");

/* [name, ISO-3166 alpha-2, dial code]. +1 covers the North-American
   numbering plan (US, Canada, Caribbean) as one entry each. */
export const PHONE_COUNTRIES = [
  ["Afghanistan", "AF", "93"], ["Albania", "AL", "355"], ["Algeria", "DZ", "213"],
  ["American Samoa", "AS", "1"], ["Andorra", "AD", "376"], ["Angola", "AO", "244"],
  ["Anguilla", "AI", "1"], ["Antigua and Barbuda", "AG", "1"], ["Argentina", "AR", "54"],
  ["Armenia", "AM", "374"], ["Australia", "AU", "61"], ["Austria", "AT", "43"],
  ["Azerbaijan", "AZ", "994"], ["Bahamas", "BS", "1"], ["Bahrain", "BH", "973"],
  ["Bangladesh", "BD", "880"], ["Barbados", "BB", "1"], ["Belarus", "BY", "375"],
  ["Belgium", "BE", "32"], ["Belize", "BZ", "501"], ["Benin", "BJ", "229"],
  ["Bermuda", "BM", "1"], ["Bhutan", "BT", "975"], ["Bolivia", "BO", "591"],
  ["Bosnia and Herzegovina", "BA", "387"], ["Botswana", "BW", "267"], ["Brazil", "BR", "55"],
  ["British Virgin Islands", "VG", "1"], ["Brunei", "BN", "673"], ["Bulgaria", "BG", "359"],
  ["Burkina Faso", "BF", "226"], ["Burundi", "BI", "257"], ["Cambodia", "KH", "855"],
  ["Cameroon", "CM", "237"], ["Canada", "CA", "1"], ["Cape Verde", "CV", "238"],
  ["Cayman Islands", "KY", "1"], ["Central African Republic", "CF", "236"], ["Chad", "TD", "235"],
  ["Chile", "CL", "56"], ["China", "CN", "86"], ["Colombia", "CO", "57"],
  ["Comoros", "KM", "269"], ["Congo", "CG", "242"], ["Congo (DRC)", "CD", "243"],
  ["Costa Rica", "CR", "506"], ["Croatia", "HR", "385"], ["Cuba", "CU", "53"],
  ["Cyprus", "CY", "357"], ["Czechia", "CZ", "420"], ["Denmark", "DK", "45"],
  ["Djibouti", "DJ", "253"], ["Dominica", "DM", "1"], ["Dominican Republic", "DO", "1"],
  ["Ecuador", "EC", "593"], ["Egypt", "EG", "20"], ["El Salvador", "SV", "503"],
  ["Equatorial Guinea", "GQ", "240"], ["Eritrea", "ER", "291"], ["Estonia", "EE", "372"],
  ["Eswatini", "SZ", "268"], ["Ethiopia", "ET", "251"], ["Fiji", "FJ", "679"],
  ["Finland", "FI", "358"], ["France", "FR", "33"], ["Gabon", "GA", "241"],
  ["Gambia", "GM", "220"], ["Georgia", "GE", "995"], ["Germany", "DE", "49"],
  ["Ghana", "GH", "233"], ["Greece", "GR", "30"], ["Greenland", "GL", "299"],
  ["Grenada", "GD", "1"], ["Guatemala", "GT", "502"], ["Guinea", "GN", "224"],
  ["Guinea-Bissau", "GW", "245"], ["Guyana", "GY", "592"], ["Haiti", "HT", "509"],
  ["Honduras", "HN", "504"], ["Hungary", "HU", "36"], ["Iceland", "IS", "354"],
  ["India", "IN", "91"], ["Indonesia", "ID", "62"], ["Iran", "IR", "98"],
  ["Iraq", "IQ", "964"], ["Ireland", "IE", "353"], ["Israel", "IL", "972"],
  ["Italy", "IT", "39"], ["Jamaica", "JM", "1"], ["Japan", "JP", "81"],
  ["Jordan", "JO", "962"], ["Kazakhstan", "KZ", "7"], ["Kenya", "KE", "254"],
  ["Kiribati", "KI", "686"], ["Kosovo", "XK", "383"], ["Kuwait", "KW", "965"],
  ["Kyrgyzstan", "KG", "996"], ["Laos", "LA", "856"], ["Latvia", "LV", "371"],
  ["Lebanon", "LB", "961"], ["Lesotho", "LS", "266"], ["Liberia", "LR", "231"],
  ["Libya", "LY", "218"], ["Liechtenstein", "LI", "423"], ["Lithuania", "LT", "370"],
  ["Luxembourg", "LU", "352"], ["Madagascar", "MG", "261"], ["Malawi", "MW", "265"],
  ["Malaysia", "MY", "60"], ["Maldives", "MV", "960"], ["Mali", "ML", "223"],
  ["Malta", "MT", "356"], ["Marshall Islands", "MH", "692"], ["Mauritania", "MR", "222"],
  ["Mauritius", "MU", "230"], ["Mexico", "MX", "52"], ["Micronesia", "FM", "691"],
  ["Moldova", "MD", "373"], ["Monaco", "MC", "377"], ["Mongolia", "MN", "976"],
  ["Montenegro", "ME", "382"], ["Morocco", "MA", "212"], ["Mozambique", "MZ", "258"],
  ["Myanmar", "MM", "95"], ["Namibia", "NA", "264"], ["Nauru", "NR", "674"],
  ["Nepal", "NP", "977"], ["Netherlands", "NL", "31"], ["New Zealand", "NZ", "64"],
  ["Nicaragua", "NI", "505"], ["Niger", "NE", "227"], ["Nigeria", "NG", "234"],
  ["North Korea", "KP", "850"], ["North Macedonia", "MK", "389"], ["Norway", "NO", "47"],
  ["Oman", "OM", "968"], ["Pakistan", "PK", "92"], ["Palau", "PW", "680"],
  ["Panama", "PA", "507"], ["Papua New Guinea", "PG", "675"], ["Paraguay", "PY", "595"],
  ["Peru", "PE", "51"], ["Philippines", "PH", "63"], ["Poland", "PL", "48"],
  ["Portugal", "PT", "351"], ["Puerto Rico", "PR", "1"], ["Qatar", "QA", "974"],
  ["Romania", "RO", "40"], ["Russia", "RU", "7"], ["Rwanda", "RW", "250"],
  ["Saint Kitts and Nevis", "KN", "1"], ["Saint Lucia", "LC", "1"], ["Saint Vincent and the Grenadines", "VC", "1"],
  ["Samoa", "WS", "685"], ["San Marino", "SM", "378"], ["Sao Tome and Principe", "ST", "239"],
  ["Saudi Arabia", "SA", "966"], ["Senegal", "SN", "221"], ["Serbia", "RS", "381"],
  ["Seychelles", "SC", "248"], ["Sierra Leone", "SL", "232"], ["Singapore", "SG", "65"],
  ["Slovakia", "SK", "421"], ["Slovenia", "SI", "386"], ["Solomon Islands", "SB", "677"],
  ["Somalia", "SO", "252"], ["South Africa", "ZA", "27"], ["South Korea", "KR", "82"],
  ["South Sudan", "SS", "211"], ["Spain", "ES", "34"], ["Sri Lanka", "LK", "94"],
  ["Sudan", "SD", "249"], ["Suriname", "SR", "597"], ["Sweden", "SE", "46"],
  ["Switzerland", "CH", "41"], ["Syria", "SY", "963"], ["Taiwan", "TW", "886"],
  ["Tajikistan", "TJ", "992"], ["Tanzania", "TZ", "255"], ["Thailand", "TH", "66"],
  ["Timor-Leste", "TL", "670"], ["Togo", "TG", "228"], ["Tonga", "TO", "676"],
  ["Trinidad and Tobago", "TT", "1"], ["Tunisia", "TN", "216"], ["Turkey", "TR", "90"],
  ["Turkmenistan", "TM", "993"], ["Tuvalu", "TV", "688"], ["Uganda", "UG", "256"],
  ["Ukraine", "UA", "380"], ["United Arab Emirates", "AE", "971"], ["United Kingdom", "GB", "44"],
  ["United States", "US", "1"], ["Uruguay", "UY", "598"], ["Uzbekistan", "UZ", "998"],
  ["Vanuatu", "VU", "678"], ["Vatican City", "VA", "379"], ["Venezuela", "VE", "58"],
  ["Vietnam", "VN", "84"], ["Yemen", "YE", "967"], ["Zambia", "ZM", "260"], ["Zimbabwe", "ZW", "263"],
];

const NIGERIA = PHONE_COUNTRIES.find(([, iso]) => iso === "NG");
/* Dial codes whose leading 0 belongs to the number itself (Italy and its
   micro-states), so it must never be stripped as a trunk prefix. */
const KEEP_LEADING_ZERO_DIALS = new Set(["39", "378", "379"]);

export function countryByIso(iso) {
  const wanted = String(iso ?? "").trim().toUpperCase();
  return PHONE_COUNTRIES.find(c => c[1] === wanted) || null;
}

export function countryByName(name) {
  const wanted = String(name ?? "").trim().toLowerCase();
  return PHONE_COUNTRIES.find(c => c[0].toLowerCase() === wanted) || null;
}

export function countryByDial(dialCode) {
  const dial = phoneDigits(dialCode);
  return PHONE_COUNTRIES.find(c => c[2] === dial) || null;
}

/* Longest dial-code prefix wins, so +1 684 (American Samoa) beats +1. */
function countryForInternationalDigits(digits) {
  let best = null;
  for (const entry of PHONE_COUNTRIES) {
    if (digits.startsWith(entry[2]) && (!best || entry[2].length > best[2].length)) best = entry;
  }
  return best;
}

function stripTrunkZero(country, national) {
  if (!country || KEEP_LEADING_ZERO_DIALS.has(country[2])) return national;
  return national.startsWith("0") ? national.slice(1) : national;
}

/* Example the form can show under the input, per selected country. */
const PHONE_EXAMPLES = {
  NG: "0810 034 6220", GH: "024 123 4567", KE: "0712 345 678", ZA: "082 123 4567",
  GB: "07123 456789", US: "202 555 0123", CA: "416 555 0123", AE: "050 123 4567", IN: "98765 43210",
};
export function phoneExample(country) {
  const entry = Array.isArray(country) ? country : countryByIso(country?.iso || country);
  return (entry && PHONE_EXAMPLES[entry[1]]) || "123 456 7890";
}

/* Parse any shape a guest types into +<dial><national>.
   opts: { dialCode } or { iso } or { country } (name) — the form's selector.
   With no opts, local numbers are Nigerian (the long-standing default) and
   +/00 numbers are read internationally. */
export function parsePhoneNumber(input, opts = {}) {
  const raw = String(input ?? "").trim();
  const fail = (error, extra = {}) => ({ valid: false, e164: "", national: "", dialCode: "", country: null, error, ...extra });
  if (!raw) return fail("Enter your phone number.");

  const international = raw.startsWith("+") || raw.startsWith("00");
  let digits = phoneDigits(raw);
  if (international && digits.startsWith("00")) digits = digits.slice(2);
  if (!digits) return fail("Enter a valid phone number.");

  const selected = opts.iso ? countryByIso(opts.iso)
    : opts.dialCode ? countryByDial(opts.dialCode)
      : opts.country ? countryByName(opts.country) : null;

  let country = null;
  let national = "";
  if (international) {
    country = countryForInternationalDigits(digits);
    if (!country) return fail("That country code isn't recognised — check the + code and try again.");
    national = stripTrunkZero(country, digits.slice(country[2].length));
  } else if (selected) {
    country = selected;
    /* "+234" typed without the plus, or the dial code typed in full. */
    national = digits.startsWith(country[2]) && digits.length > country[2].length + 3
      ? digits.slice(country[2].length)
      : digits;
    national = stripTrunkZero(country, national);
  } else {
    country = NIGERIA;
    national = digits.startsWith("234") && digits.length > 10 ? digits.slice(3) : digits;
    national = stripTrunkZero(country, national);
  }

  const totalDigits = country[2].length + national.length;
  let valid = national.length >= 4 && national.length <= 13 && totalDigits <= 15 && totalDigits >= 7;
  /* Nigerian national numbers are exactly 10 digits once the trunk 0 is off. */
  if (country[1] === "NG") valid = valid && national.length === 10;
  if (!valid) {
    return fail(`Enter a valid ${country[0]} number, e.g. ${phoneExample(country)}.`, {
      national, dialCode: `+${country[2]}`, country,
    });
  }
  return { valid: true, e164: `+${country[2]}${national}`, national, dialCode: `+${country[2]}`, country, error: "" };
}

export const isPhone = (value, opts) => parsePhoneNumber(value, opts).valid;

/* 0810… → +234810…: one shape for wa.me links and for the database. */
export function normalizePhone(value, opts) {
  const parsed = parsePhoneNumber(value, opts);
  if (parsed.valid) return parsed.e164;
  const digits = phoneDigits(value);
  if (!digits) return "";
  /* Legacy fallback for anything unparseable already on file. */
  if (digits.startsWith("0") && digits.length === 11) return `+234${digits.slice(1)}`;
  return `+${digits}`;
}

/* ---------- government ID: NIN, voter's card, or passport ---------- */
/* Format checks only — shape, not existence. A well-formed number proves the
   guest typed a plausible ID; confirming it against NIMC/INEC/Immigration
   needs a verification provider, which is a later step (see
   docs/notifications.md). Each hint shows a sample so a guest never has to
   guess what to type.
   - NIN: exactly 11 digits, no letters (NIMC).
   - Voter's Card: the VIN beside "VIN" on the PVC — 19 letters/numbers
     (the INEC portal also accepts the last 10 digits, so both are taken).
   - Passport: Nigerian e-passports are a letter + 8 digits (A01234567);
     foreign passports vary, so 6–12 letters/numbers with at least one of
     each is accepted. */
export const GOV_ID_TYPES = {
  nin: {
    label: "NIN (National Identification Number)",
    hint: "11 digits only, e.g. 12345678901 — on your NIMC slip or card. No spaces or letters.",
    placeholder: "12345678901",
  },
  voters_card: {
    label: "Voter's Card (PVC / VIN)",
    hint: "The 19 letters/numbers beside “VIN” on your PVC, e.g. 90F5AF9CD8295785273. The last 10 characters also work.",
    placeholder: "90F5AF9CD8295785273",
  },
  passport: {
    label: "International Passport",
    hint: "Passport number at the top-right of the data page — Nigerian passports look like A01234567 (letter + 8 numbers); other countries vary.",
    placeholder: "A01234567",
  },
};

export const GOV_ID_KEYS = Object.keys(GOV_ID_TYPES);

export function normalizeGovId(type, value) {
  const raw = String(value ?? "").trim().toUpperCase();
  if (type === "nin") return raw.replace(/\D/g, "");
  return raw.replace(/[\s-]/g, "");
}

export function validateGovId(type, value) {
  const meta = GOV_ID_TYPES[type];
  if (!meta) return { valid: false, normalized: "", error: "Choose one ID type: NIN, voter's card, or passport.", hint: "" };
  const normalized = normalizeGovId(type, value);
  let valid = false;
  if (type === "nin") valid = /^\d{11}$/.test(normalized);
  else if (type === "voters_card") valid = /^[A-Z0-9]+$/.test(normalized) && (normalized.length === 19 || normalized.length === 10);
  else valid = /^[A-Z0-9]{6,12}$/.test(normalized) && /[A-Z]/.test(normalized) && /\d/.test(normalized);
  return {
    valid,
    normalized,
    label: meta.label,
    hint: meta.hint,
    placeholder: meta.placeholder,
    error: valid ? "" : meta.hint,
  };
}

export const isGovId = (type, value) => validateGovId(type, value).valid;

/* ---------- names, notes ---------- */
export const isName = value => {
  const name = String(value ?? "").trim();
  return name.length >= LIMITS.nameMin && name.length <= LIMITS.nameMax;
};

export const isNotes = value => String(value ?? "").length <= LIMITS.notesMax;

/* ---------- dates ---------- */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value) {
  const text = String(value ?? "").slice(0, 10);
  if (!DATE_RE.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export const nightsBetween = (checkIn, checkOut) => {
  const ms = Date.parse(`${String(checkOut).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(checkIn).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : 0;
};

/* The stay itself: ordered, not absurdly long, not in the past. `today` is passed
   in so the caller decides what "today" means (the server uses Abuja time). */
export function checkStay({ checkIn, checkOut, today, maxNights = LIMITS.maxNights } = {}) {
  if (!isISODate(checkIn) || !isISODate(checkOut)) return "Dates must be in YYYY-MM-DD format.";
  const nights = nightsBetween(checkIn, checkOut);
  if (!(nights > 0)) return "Check-out must be after check-in.";
  if (nights > maxNights) return `Stays longer than ${maxNights} nights need a quick message to us first.`;
  if (today && String(checkIn).slice(0, 10) < today) return "Check-in cannot be in the past.";
  return "";
}

/* ---------- booking reference ---------- */
export const isReference = value => {
  const ref = String(value ?? "").trim();
  return ref.length >= LIMITS.referenceLength && /^[A-Za-z0-9-]+$/.test(ref) && ref.length <= 40;
};

export const isGuestCount = (value, max = LIMITS.guestsMax) => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= max;
};
