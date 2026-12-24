/* Accessibility labels and WhatsApp hand-off (until a backend is connected). */
import { CONFIG } from "../config.js";
import { APARTMENTS } from "../data/apartments.js";
import { BookingService } from "../services/booking-service.js";

const wa = text => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
function waButton(text, label) {
  const a = Object.assign(document.createElement("a"), { className: "btn btn-primary wa-next", href: wa(text), target: "_blank", rel: "noopener", textContent: label });
  return a;
}

let n = 0;
function linkLabels() {
  document.querySelectorAll("label:not([for])").forEach(label => {
    if (label.control) return;
    const field = label.parentElement.querySelector("input,select,textarea");
    if (!field) return;
    field.id ||= `field-${++n}`;
    label.htmlFor = field.id;
  });
}
linkLabels();
new MutationObserver(linkLabels).observe(document.body, { childList: true, subtree: true });

const success = document.querySelector("#booking-success-root");
const booking = success && BookingService.getByReference(new URLSearchParams(location.search).get("ref") || "");
if (booking) {
  const apartment = APARTMENTS.find(a => a.id === booking.apartmentId);
  const g = booking.guest;
  success.before(waButton(`Booking request ${booking.reference}\n${apartment?.name || ""}\nCheck-in: ${booking.checkIn}\nCheck-out: ${booking.checkOut}\nAdults: ${booking.adults}, children: ${booking.children}\nName: ${g.firstName} ${g.lastName}\nPhone: ${g.phone}${booking.specialRequests ? "\nRequests: " + booking.specialRequests : ""}`,
    "One more step: send your request on WhatsApp"));
}

document.addEventListener("submit", e => {
  if (e.target.id !== "contact-form") return;
  const value = id => document.getElementById(id)?.value.trim() || "";
  const text = `Hello, I am ${value("contact-name")} (${value("contact-email")}).\n${value("contact-message")}`;
  setTimeout(() => {
    const result = document.querySelector("#contact-result");
    if (result?.innerHTML) result.replaceChildren(waButton(text, "Send this message on WhatsApp"));
  });
}, true);
