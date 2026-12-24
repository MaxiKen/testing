export const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
/* Accepts Nigerian (+234 / 0...) and general international numbers. */
export const isPhone = v => /^\+?[\d\s()-]{7,18}$/.test(String(v).trim()) && String(v).replace(/\D/g, "").length >= 10;
export const isRequired = v => String(v ?? "").trim().length > 0;
/* Mark a .field wrapper invalid and show its .field-error message. */
export function setFieldError(input, message = "") {
  const field = input.closest(".field");
  if (!field) return !message;
  field.classList.toggle("invalid", Boolean(message));
  const err = field.querySelector(".field-error");
  if (err && message) err.textContent = message;
  input.setAttribute("aria-invalid", message ? "true" : "false");
  return !message;
}
