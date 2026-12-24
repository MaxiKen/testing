import { CONFIG } from "../config.js";
import { pageUrl, homeUrl, escapeHtml } from "../utils/helpers.js";
import { LocationService } from "../services/location-service.js";

function footerData(){return{locations:LocationService.getBookable(),whatsappUrl:`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(CONFIG.whatsappMessage)}`,year:new Date().getFullYear()};}
function locationLinks(locations){return locations.length?locations.map(l=>`<a href="${pageUrl("location-details.html")}?slug=${encodeURIComponent(l.slug)}">${escapeHtml(l.name)}, ${escapeHtml(l.city)}</a>`).join(""):`<span>Coming soon</span>`;}
function legalLinks(){return `<a href="${pageUrl("privacy-policy.html")}">Privacy</a> · <a href="${pageUrl("terms.html")}">Terms</a> · <a href="${pageUrl("cancellation-policy.html")}">Cancellation</a> · <a href="${pageUrl("cookie-policy.html")}">Cookies</a>`;}
function newsletter(id){return `<form class="newsletter-form" data-newsletter><label class="sr-only" for="${id}">Email for offers</label><input id="${id}" type="email" placeholder="Email for occasional offers" required><button class="btn btn-accent btn-sm" type="submit">Join</button></form>`;}

export function renderFooter(el){if(!el)return;const d=footerData();el.className="site-footer footer-rail";
 el.innerHTML=`<div class="container">
  <div class="footer-cta"><div><p class="eyebrow">Mabushi, Abuja</p><h2>Stay somewhere calm,<br>comfortable and easy.</h2></div><div class="footer-cta-actions"><a class="btn btn-accent" href="${pageUrl("apartments.html")}">View apartments</a><a class="btn btn-white" href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp us</a></div></div>
  <div class="footer-grid">
   <div><a class="logo" href="${homeUrl()}"><span class="logo-mark" aria-hidden="true">${escapeHtml(CONFIG.logoText)}</span>${escapeHtml(CONFIG.businessName)}</a><p style="margin-top:1rem">${escapeHtml(CONFIG.tagline)}</p>${newsletter("newsletter-email-1")}</div>
   <div><h4>Explore</h4><div class="footer-links"><a href="${pageUrl("apartments.html")}">All apartments</a><a href="${pageUrl("locations.html")}">Locations</a><a href="${pageUrl("reviews.html")}">Guest reviews</a><a href="${pageUrl("booking-lookup.html")}">Find my booking</a><a href="${pageUrl("faq.html")}">FAQs</a></div></div>
   <div><h4>Locations</h4><div class="footer-links">${locationLinks(d.locations)}</div></div>
   <div><h4>Contact</h4><div class="footer-links"><a href="tel:${CONFIG.phoneHref}">${escapeHtml(CONFIG.phone)}</a><a href="${d.whatsappUrl}" target="_blank" rel="noopener">WhatsApp us</a><a href="${escapeHtml(CONFIG.socials.instagram)}" target="_blank" rel="noopener">${escapeHtml(CONFIG.instagramHandle)}</a><a href="mailto:${CONFIG.email}">${escapeHtml(CONFIG.email)}</a><a href="${escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener">${escapeHtml(CONFIG.address)}</a></div></div>
  </div>
  ${CONFIG.office?.show ? `<p class="footer-office"><small>${escapeHtml(CONFIG.office.label)}: ${escapeHtml(CONFIG.office.address)}</small></p>` : ""}
  <div class="footer-bottom"><span>© ${d.year} ${escapeHtml(CONFIG.businessName)}. All rights reserved.</span><span>${legalLinks()}</span></div>
 </div>`;}
