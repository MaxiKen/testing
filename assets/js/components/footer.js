import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, escapeHtml } from "../utils/helpers.js";
import { LocationService } from "../services/location-service.js";

function footerData(){return{locations:LocationService.getBookable(),whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`,year:new Date().getFullYear()};}
function locationLinks(locations){return locations.length?locations.map(l=>`<a href="${pageUrl("location-details.html")}?slug=${encodeURIComponent(l.slug)}">${escapeHtml(l.name)}, ${escapeHtml(l.city)}</a>`).join(""):`<span>Coming soon</span>`;}
function legalLinks(){return `<a href="${pageUrl("privacy-policy.html")}">Privacy</a> · <a href="${pageUrl("terms.html")}">Terms</a> · <a href="${pageUrl("cancellation-policy.html")}">Cancellation</a> · <a href="${pageUrl("cookie-policy.html")}">Cookies</a>`;}
/* Area line built from the Admin address, so the footer never goes stale. */
function areaLabel(){
  const parts = String(CONFIG.address || "").split(",").map(s => s.trim()).filter(Boolean);
  if (parts.length >= 3) return `${parts[parts.length - 3]}, ${parts[parts.length - 2]}`;
  if (parts.length === 2) return parts.join(", ");
  return CONFIG.tagline || "Abuja";
}
function newsletter(id){return `<form class="newsletter-form" data-newsletter><label class="sr-only" for="${id}">Email for offers</label><input id="${id}" type="email" placeholder="Email for occasional offers" required><button class="btn btn-accent btn-sm" type="submit">Join</button></form>`;}

export function renderFooter(el){if(!el)return;const d=footerData();el.className="site-footer footer-editorial";
 el.innerHTML=`<div class="container">
  <a class="footer-wordmark" href="${homeUrl()}" aria-label="${escapeHtml(CONFIG.businessName)} home">MOSPHAT</a>
  <div class="footer-grid">
   <div><p class="footer-editorial-tagline">Luxury Apartment<br><em>${escapeHtml(areaLabel())}</em></p><p>${escapeHtml(CONFIG.address)}</p></div>
   <div><h4>Explore</h4><div class="footer-links"><a href="${pageUrl("apartments.html")}">Apartments</a><a href="${pageUrl("locations.html")}">Locations</a><a href="${pageUrl("about.html")}">About</a><a href="${pageUrl("contact.html")}">Contact</a><a href="${pageUrl("booking-lookup.html")}">Find my booking</a></div></div>
   <div><h4>Contact</h4><div class="footer-links"><a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp · ${escapeHtml(CONFIG.phone)}</a><a href="${escapeHtml(CONFIG.socials.instagram)}" target="_blank" rel="noopener">${escapeHtml(CONFIG.instagramHandle)}</a><a href="mailto:${CONFIG.email}">${escapeHtml(CONFIG.email)}</a><a href="${escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener">Open in Google Maps</a></div></div>
   <div><h4>Stay in touch</h4><p>Occasional availability and offers.</p>${newsletter("newsletter-email-3")}</div>
  </div>
  ${CONFIG.office?.show ? `<p class="footer-office"><small>${escapeHtml(CONFIG.office.label)}: ${escapeHtml(CONFIG.office.address)}</small></p>` : ""}
  <div class="footer-bottom"><span>© ${d.year} ${escapeHtml(CONFIG.businessName)}. All rights reserved.</span><span>${legalLinks()}</span></div>
 </div>`;}
