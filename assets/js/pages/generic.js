import { qs, escapeHtml, pageUrl } from "../utils/helpers.js";
import { REVIEWS, onReviewsChanged, reviewsReady, refreshReviews } from "../data/reviews.js";
import { ApartmentService } from "../services/apartment-service.js";
import { renderPagination, paginate } from "../components/pagination.js";
import { formatDate } from "../utils/formatters.js";
import { onApartmentsChanged } from "../data/apartments.js";
import { isEmail, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";
import { showLoading, showError } from "../components/data-state.js";
import { friendlyMessage } from "../utils/net.js";
import { CONFIG } from "../config.js";

/* Contact form — opens WhatsApp directly with name, subject, and message */
const contactForm = qs("#contact-form");
contactForm?.addEventListener("submit", e => {
  e.preventDefault();
  let ok = true;
  const name = qs("#contact-name").value.trim();
  const subject = qs("#contact-subject")?.value.trim() || "General inquiry";
  const message = qs("#contact-message").value.trim();
  ok = setFieldError(qs("#contact-name"), isRequired(name) ? "" : "Enter your name") && ok;
  ok = setFieldError(qs("#contact-message"), message.length >= 10 ? "" : "Please write a little more (10+ characters)") && ok;
  if (!ok) return;
  const text = `Hello, my name is ${name}.\nSubject: ${subject}\n\n${message}`;
  const waUrl = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
  window.open(waUrl, "_blank", "noopener");
  qs("#contact-result").innerHTML =
    `<div class="notice">Opening WhatsApp… If it didn't open automatically,
     <a class="text-link" href="${waUrl}" target="_blank" rel="noopener">click here to send your message on WhatsApp</a>.</div>`;
  contactForm.reset();
  toast("Opening WhatsApp…");
});

/* Reviews page */
const reviewsRoot = qs("#reviews-root");
if (reviewsRoot) startReviewsPage(reviewsRoot);

function startReviewsPage(root) {
  function renderList() {
    if (!REVIEWS.length) {
      root.innerHTML = `<div class="empty-state">
        <h3>No published reviews yet</h3>
        <p>We only publish genuine feedback from completed stays. Once guests have stayed
           with us and shared their experience, their reviews and ratings will appear here.</p>
        <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Explore apartments</a></div>`;
      return;
    }

    let page = 1; const pageSize = 9;
    const avg = (REVIEWS.reduce((s, r) => s + r.rating, 0) / REVIEWS.length).toFixed(1);

    function render() {
      const totalPages = Math.ceil(REVIEWS.length / pageSize);
      root.innerHTML = `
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
    /* Each review names the apartment it is about; that name comes from the
       live inventory, so redraw once it has arrived (and on a retry). */
    onApartmentsChanged(render);
    onReviewsChanged(render);
  }

  /* The review list is a real request (GET /api/reviews), so it gets the same
     three states as everything else: loading, loaded, or "try again". */
  async function load() {
    showLoading(root, "Loading reviews…");
    const result = await reviewsReady;
    if (result.ok) { root.removeAttribute("aria-busy"); renderList(); return; }
    showError(root, {
      title: "We could not load the reviews",
      message: friendlyMessage(result.error),
      onRetry: async () => {
        showLoading(root, "Loading reviews…");
        const retry = await refreshReviews();
        if (retry.ok) renderList();
        else showError(root, { title: "We could not load the reviews", message: friendlyMessage(retry.error) });
      },
    });
  }
  load();
}
