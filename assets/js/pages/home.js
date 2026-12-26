import { qs, escapeHtml, pageUrl, assetUrl } from "../utils/helpers.js";
import { ApartmentService } from "../services/apartment-service.js";
import { LocationService } from "../services/location-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { searchBarHTML, initSearchForms } from "../components/search.js";
import { REVIEWS, onReviewsChanged } from "../data/reviews.js";
import { gateApartmentsPage } from "../components/data-state.js";

/* Search and reviews need no API call, so they render immediately. */
const searchSlot = qs("#home-search");
if (searchSlot) { searchSlot.innerHTML = searchBarHTML(); initSearchForms(); }

/* Reviews — the section stays hidden until there is genuine feedback to show.
   The list arrives on its own bounded request, so it is drawn now (empty) and
   again when it lands; a failure simply keeps the section hidden. */
function renderReviews() {
  const reviewsSlot = qs("#home-reviews");
  if (!reviewsSlot) return;
  const reviewsSection = qs("#reviews-section");
  const hasReviews = REVIEWS.length > 0;
  if (reviewsSection) reviewsSection.hidden = !hasReviews;
  reviewsSlot.innerHTML = hasReviews ? `<div class="grid-3">${REVIEWS.slice(0, 3).map(r => `
        <article class="card review-card">
          <p class="rating">${r.rating} / 5</p>
          <p style="margin-block:.7rem">“${escapeHtml(r.comment)}”</p>
          <strong>${escapeHtml(r.guestName)}</strong>
        </article>`).join("")}</div>` : "";
}
renderReviews();
onReviewsChanged(renderReviews);

/* Everything below is inventory, so it waits for the shared /api/apartments
   request: a spinner first, then the cards — or a "try again" panel where an
   empty page used to pretend there were no apartments. */
function renderInventory() {
  /* Live counts — always correct as inventory grows */
  const all = ApartmentService.getAll();
  const locations = LocationService.getBookable();
  const uniqueLocations = new Set(all.map(a => (a.neighbourhood || a.locationId || "").trim().toLowerCase()).filter(Boolean));
  qs("[data-stat-apartments]") && (qs("[data-stat-apartments]").textContent = all.length);
  qs("[data-stat-locations]") && (qs("[data-stat-locations]").textContent = uniqueLocations.size || locations.length);

  /* Featured apartments (dynamic — never hardcoded cards) */
  const featured = ApartmentService.getFeatured();
  const featuredGrid = qs("#featured-grid");
  if (featuredGrid) {
    const list = (featured.length ? featured : all).slice(0, 6);
    featuredGrid.innerHTML = list.length ? propertyGridHTML(list)
      : `<div class="empty-state"><h3>Apartments coming soon</h3><p>We are preparing our first stays.</p></div>`;
  }

  /* Explore locations — derived live from Postgres apartments */
  const locGrid = qs("#locations-grid");
  if (locGrid) {
    const grouped = new Map();
    for (const a of all) {
      const name = (a.neighbourhood || a.city || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!grouped.has(key)) {
        grouped.set(key, {
          name,
          city: a.city || "Abuja",
          image: a.images?.[0]?.src || "",
          count: 0,
        });
      }
      const g = grouped.get(key);
      g.count++;
      if (!g.image && a.images?.[0]?.src) g.image = a.images[0].src;
    }
    const liveLocations = [...grouped.values()];
    locGrid.innerHTML = liveLocations.length ? liveLocations.map(l => `
    <article class="location-card">
      ${l.image ? `<img src="${assetUrl(l.image)}" alt="${escapeHtml(l.name)}, ${escapeHtml(l.city)}" loading="lazy">` : ""}
      <div class="location-card-body">
        <h3>${escapeHtml(l.name)}</h3>
        <p>${escapeHtml(l.city)}</p>
        <p>${l.count} apartment${l.count === 1 ? "" : "s"} available</p>
        <div class="location-card-actions"><a class="btn btn-white btn-sm" href="${pageUrl("apartments.html")}?q=${encodeURIComponent(l.name)}">Explore ${escapeHtml(l.name)}</a></div>
      </div>
    </article>`).join("")
      : `<div class="empty-state"><h3>Locations coming soon</h3></div>`;
  }
}

gateApartmentsPage({
  targets: [qs("#featured-grid"), qs("#locations-grid")],
  loading: "Loading apartments…",
  errorTitle: "We could not load the apartments",
  render: renderInventory,
});
