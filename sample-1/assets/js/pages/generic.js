import { qs, escapeHtml, pageUrl } from "../utils/helpers.js";
import { REVIEWS } from "../data/reviews.js";
import { ApartmentService } from "../services/apartment-service.js";
import { renderPagination, paginate } from "../components/pagination.js";
import { formatDate } from "../utils/formatters.js";
import { isEmail, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";
import { CONFIG } from "../config.js";

/* Contact form (demo — wire to backend/email service later) */
const contactForm = qs("#contact-form");
contactForm?.addEventListener("submit", e => {
  e.preventDefault();
  let ok = true;
  ok = setFieldError(qs("#contact-name"), isRequired(qs("#contact-name").value) ? "" : "Enter your name") && ok;
  ok = setFieldError(qs("#contact-email"), isEmail(qs("#contact-email").value) ? "" : "Enter a valid email address") && ok;
  ok = setFieldError(qs("#contact-message"), qs("#contact-message").value.trim().length >= 10 ? "" : "Please write a little more (10+ characters)") && ok;
  if (!ok) return;
  qs("#contact-result").innerHTML =
    `<div class="notice">Please send your message on WhatsApp.
     For a real reply today, WhatsApp us on
     <a class="text-link" href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener">${escapeHtml(CONFIG.phone)}</a>.</div>`;
  contactForm.reset();
  toast("Message sent (demo).");
});

/* Reviews page */
const reviewsRoot = qs("#reviews-root");
if (reviewsRoot) {
  if (!REVIEWS.length) {
    reviewsRoot.innerHTML = `<div class="empty-state">
      <h3>No published reviews yet</h3>
      <p>We only publish genuine feedback from completed stays. Once guests have stayed
         with us and shared their experience, their reviews and ratings will appear here.</p>
      <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Explore apartments</a></div>`;
  } else {
    let page = 1; const pageSize = 9;
    const avg = (REVIEWS.reduce((s, r) => s + r.rating, 0) / REVIEWS.length).toFixed(1);
    function render() {
      const totalPages = Math.ceil(REVIEWS.length / pageSize);
      reviewsRoot.innerHTML = `
        <div class="card info-card" style="margin-bottom:1.6rem">
          <div class="stat-row">
            <div class="stat"><b>${avg} / 5</b>Average rating</div>
            <div class="stat"><b>${REVIEWS.length}</b>Guest reviews</div>
          </div>
          ${[5,4,3,2,1].map(star => {
            const n = REVIEWS.filter(r => Math.round(r.rating) === star).length;
            const pct = Math.round(n / REVIEWS.length * 100);
            return `<div style="display:grid;grid-template-columns:52px 1fr 44px;gap:.8rem;align-items:center;margin-top:.6rem">
              <span class="small">${star} ★</span>
              <span style="background:var(--color-bg-alt);border-radius:999px;height:10px;overflow:hidden">
                <span style="display:block;height:100%;width:${pct}%;background:var(--color-accent)"></span></span>
              <span class="small">${pct}%</span></div>`;
          }).join("")}
        </div>
        <div class="grid-3">${paginate(REVIEWS, page, pageSize).map(r => {
          const a = ApartmentService.getById(r.apartmentId);
          return `<article class="card review-card">
            <p class="rating">${r.rating} / 5</p>
            <p style="margin-block:.7rem">“${escapeHtml(r.comment)}”</p>
            <strong>${escapeHtml(r.guestName)}</strong>
            <p class="small">${formatDate(r.date)}${a ? " · " + escapeHtml(a.name) : ""}</p>
          </article>`; }).join("")}</div>
        <div id="reviews-pagination"></div>`;
      renderPagination(qs("#reviews-pagination"), { page, totalPages,
        total: REVIEWS.length, pageSize, onPage: p => { page = p; render(); } });
    }
    render();
  }
}

/* Contact details come from central CONFIG */
document.querySelectorAll("[data-config-phone]").forEach(el => { el.textContent = CONFIG.phone; el.href = "tel:" + CONFIG.phoneHref; });
document.querySelectorAll("[data-config-email]").forEach(el => { el.textContent = CONFIG.email; el.href = "mailto:" + CONFIG.email; });
document.querySelectorAll("[data-config-whatsapp]").forEach(el => { el.href = "https://wa.me/" + CONFIG.whatsapp; });
document.querySelectorAll("[data-config-address]").forEach(el => { el.textContent = CONFIG.address; });
