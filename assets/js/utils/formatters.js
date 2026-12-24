import { CONFIG } from "../config.js";
export function formatPrice(amount, currency = CONFIG.currency) {
  try {
    return new Intl.NumberFormat(CONFIG.locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch { return CONFIG.currencySymbol + Number(amount).toLocaleString("en-NG"); }
}
export function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso + "T12:00:00").toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
