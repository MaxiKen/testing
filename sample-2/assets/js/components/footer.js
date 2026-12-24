import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, escapeHtml } from "../utils/helpers.js";
import { LocationService } from "../services/location-service.js";

function footerData(){return{locations:LocationService.getBookable(),whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`,year:new Date().getFullYear()};}
function locationLinks(locations){return locations.length?locations.map(l=>`<a href="${pageUrl("location-details.html")}?slug=${encodeURIComponent(l.slug)}">${escapeHtml(l.name)}, ${escapeHtml(l.city)}</a>`).join(""):`<span>Coming soon</span>`;}
function legalLinks(){return `<a href="${pageUrl("privacy-policy.html")}">Privacy</a> · <a href="${pageUrl("terms.html")}">Terms</a> · <a href="${pageUrl("cancellation-policy.html")}">Cancellation</a> · <a href="${pageUrl("cookie-policy.html")}">Cookies</a>`;}
function newsletter(id){return `<form class="newsletter-form" data-newsletter><label class="sr-only" for="${id}">Email for offers</label><input id="${id}" type="email" placeholder="Email for occasional offers" required><button class="btn btn-accent btn-sm" type="submit">Join</button></form>`;}

export function renderFooter(el){if(!el)return;const d=footerData();el.className="site-footer footer-app";
 el.innerHTML=`<div class="container">
  <div class="footer-app-top"><div><a class="logo" href="${homeUrl()}"><span class="logo-mark" aria-hidden="true">${escapeHtml(CONFIG.logoText)}</span>${escapeHtml(CONFIG.businessName)}</a><p>${escapeHtml(CONFIG.address)}</p></div><div class="footer-contact-pills"><a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp</a><a href="${escapeHtml(CONFIG.socials.instagram)}" target="_blank" rel="noopener">Instagram</a><a href="mailto:${CONFIG.email}">Email</a><a href="${escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener">Google Maps</a></div></div>
  <div class="footer-app-grid">
   <div><h4>Stay</h4><div class="footer-links"><a href="${pageUrl("apartments.html")}">All apartments</a><a href="${pageUrl("locations.html")}">Mabushi location</a><a href="${pageUrl("booking-lookup.html")}">Find my booking</a><a href="${pageUrl("wishlist.html")}">Saved apartments</a></div></div>
   <div><h4>Company</h4><div class="footer-links"><a href="${pageUrl("about.html")}">About</a><a href="${pageUrl("contact.html")}">Contact</a><a href="${pageUrl("reviews.html")}">Reviews</a><a href="${pageUrl("faq.html")}">FAQs</a></div></div>
   <div><h4>Locations</h4><div class="footer-links">${locationLinks(d.locations)}</div></div>
   <div><h4>Offers</h4><p>Occasional availability and stay offers.</p>${newsletter("newsletter-email-2")}</div>
  </div>
  ${CONFIG.office?.show ? `<p class="footer-office"><small>${escapeHtml(CONFIG.office.label)}: ${escapeHtml(CONFIG.office.address)}</small></p>` : ""}
  <div class="footer-bottom"><span>© ${d.year} ${escapeHtml(CONFIG.businessName)}</span><span>${legalLinks()}</span></div>
 </div>`;}
