import { qs, escapeHtml, pageUrl, assetUrl } from "../utils/helpers.js";
import { ApartmentService } from "../services/apartment-service.js";
import { LocationService } from "../services/location-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { searchBarHTML, initSearchForms } from "../components/search.js";
import { REVIEWS } from "../data/reviews.js";
import { StorageService } from "../services/storage-service.js";
import { formatDate, plural } from "../utils/formatters.js";
import { videoFrameHTML, videoKind } from "../components/video.js";

/* Reviews store their apartment as an id, a slug or a name — match any of them
   locally so this page never depends on a helper that may not be cached yet. */
function matchApartment(ref) {
  const key = String(ref || "").trim();
  if (!key) return null;
  const lower = key.toLowerCase();
  try {
    const list = ApartmentService.getAll();
    return list.find(a => a.id === key)
      || list.find(a => a.slug === key)
      || list.find(a => String(a.name || "").toLowerCase() === lower)
      || null;
  } catch { return null; }
}

/* Search */
const searchSlot = qs("#home-search");
if (searchSlot) { searchSlot.innerHTML = searchBarHTML(); initSearchForms(); }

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

/* Featured video — section only exists when a video exists */
const withVideo = all.find(a => a.videos?.length);
const videoSection = qs("#video-section");
if (videoSection && !withVideo) videoSection.remove();
if (videoSection && withVideo) {
  const v = withVideo.videos[0];
  const src = assetUrl(v.src || "");
  const isFile = videoKind(src) === "file";
  videoSection.hidden = false;
  qs("#video-slot").innerHTML = `
    <div class="split">
      ${videoFrameHTML({ src, title: v.title || `${withVideo.name} video tour`, poster: assetUrl(v.poster || withVideo.images[0]?.src || "") })}
      <div>
        <p class="eyebrow">Video tour</p>
        <h2 style="margin-block:.6rem">${escapeHtml(withVideo.name)}</h2>
        <p>${escapeHtml(withVideo.neighbourhood)}, ${escapeHtml(withVideo.city)}. ${escapeHtml(v.title || "")}</p>
        <div style="display:flex;gap:.7rem;margin-top:1.4rem;flex-wrap:wrap">
          ${isFile ? `<button class="btn btn-primary" id="video-toggle">▶ Play tour</button>` : ""}
          <a class="btn btn-outline" href="${pageUrl("apartment-details.html")}?slug=${encodeURIComponent(withVideo.slug)}">View apartment</a>
        </div>
      </div>
    </div>`;
  const video = qs("#featured-video"), toggle = qs("#video-toggle");
  if (video && toggle) {
    toggle.onclick = () => video.paused ? video.play() : video.pause();
    video.addEventListener("play", () => toggle.textContent = "❚❚ Pause");
    video.addEventListener("pause", () => toggle.textContent = "▶ Play tour");
    video.addEventListener("error", () => { qs("#video-slot").innerHTML =
      `<div class="empty-state"><h3>Video unavailable</h3><p>The tour video could not be loaded. Photos are on the apartment page.</p></div>`; }, true);
  }
}

/* Reviews — genuine only; neutral placeholder until supplied */
const reviewsSlot = qs("#home-reviews");
if (reviewsSlot) {
  if (REVIEWS.length) {
    const average = (REVIEWS.reduce((sum, r) => sum + Number(r.rating || 0), 0) / REVIEWS.length).toFixed(1);
    const latest = [...REVIEWS].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 3);
    reviewsSlot.innerHTML = `
      <p class="reviews-summary"><strong>${average} / 5</strong> average from ${plural(REVIEWS.length, "review")} · <a class="text-link" href="${pageUrl("reviews.html")}">read every review</a></p>
      <div class="grid-3">${latest.map(r => {
        const apartment = matchApartment(r.apartmentId);
        return `<article class="card review-card">
          <p class="rating">${r.rating} / 5</p>
          <p style="margin-block:.7rem">“${escapeHtml(r.comment)}”</p>
          <strong>${escapeHtml(r.guestName)}</strong>
          <p class="small muted">${apartment ? escapeHtml(apartment.name) + " · " : ""}${r.date ? formatDate(r.date) : ""}</p>
        </article>`;
      }).join("")}</div>`;
  } else {
    reviewsSlot.innerHTML = `<div class="empty-state">
         <h3>Guest reviews will appear here</h3>
         <p>We only publish genuine feedback from completed stays, so this space stays empty until our first guests have stayed and shared their experience.</p>
         <a class="btn btn-outline btn-sm" href="${pageUrl("apartments.html")}">Explore apartments</a>
       </div>`;
  }
}

/* Recently viewed */
const recentIds = StorageService.getRecentlyViewed();
const recent = recentIds.map(id => ApartmentService.getById(id)).filter(Boolean);
const recentSection = qs("#recent-section");
if (recentSection && recent.length) {
  recentSection.hidden = false;
  qs("#recent-grid").innerHTML = propertyGridHTML(recent.slice(0, 3));
}
