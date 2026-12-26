import { qs, escapeHtml, pageUrl, assetUrl } from "../utils/helpers.js";
import { ApartmentService } from "../services/apartment-service.js";
import { LocationService } from "../services/location-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { APARTMENTS_STATUS, APARTMENTS_READY } from "../data/apartments.js";
import { loadErrorHTML } from "../components/load-error.js";
import { searchBarHTML, initSearchForms } from "../components/search.js";
import { REVIEWS } from "../data/reviews.js";
import { StorageService } from "../services/storage-service.js";

/* Wait for the live list (never longer than the data layer allows) so this
   page renders exactly once, with real data. */
await APARTMENTS_READY;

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
  featuredGrid.classList.remove("page-loading");   // filled: not a stuck page
  const list = (featured.length ? featured : all).slice(0, 6);
  featuredGrid.innerHTML = list.length ? propertyGridHTML(list)
    : (APARTMENTS_STATUS.failed
        ? loadErrorHTML({ title: "We couldn't load our stays", message: "Our listings did not arrive in time — this is usually a slow connection. Try again in a moment.", inline: true })
        : `<div class="empty-state"><h3>Apartments coming soon</h3><p>We are preparing our first stays.</p></div>`);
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
if (videoSection && withVideo) {
  const v = withVideo.videos[0];
  videoSection.hidden = false;
  qs("#video-slot").innerHTML = `
    <div class="split">
      <div class="video-frame">
        <video id="featured-video" controls preload="none" poster="${assetUrl(v.poster || withVideo.images[0]?.src || "")}">
          <source src="${assetUrl(v.src)}" type="video/mp4">
          Your browser does not support video playback.
        </video>
      </div>
      <div>
        <p class="eyebrow">Video tour</p>
        <h2 style="margin-block:.6rem">${escapeHtml(withVideo.name)}</h2>
        <p>${escapeHtml(withVideo.neighbourhood)}, ${escapeHtml(withVideo.city)}. ${escapeHtml(v.title || "")}</p>
        <div style="display:flex;gap:.7rem;margin-top:1.4rem;flex-wrap:wrap">
          <button class="btn btn-primary" id="video-toggle">▶ Play tour</button>
          <a class="btn btn-outline" href="${pageUrl("apartment-details.html")}?slug=${encodeURIComponent(withVideo.slug)}">View apartment</a>
        </div>
      </div>
    </div>`;
  const video = qs("#featured-video"), toggle = qs("#video-toggle");
  toggle.onclick = () => video.paused ? video.play() : video.pause();
  video.addEventListener("play", () => toggle.textContent = "❚❚ Pause");
  video.addEventListener("pause", () => toggle.textContent = "▶ Play tour");
  video.addEventListener("error", () => { qs("#video-slot").innerHTML =
    `<div class="empty-state"><h3>Video unavailable</h3><p>The tour video could not be loaded. Photos are on the apartment page.</p></div>`; }, true);
}

/* Reviews — genuine only; neutral placeholder until supplied */
const reviewsSlot = qs("#home-reviews");
if (reviewsSlot) {
  reviewsSlot.innerHTML = REVIEWS.length
    ? `<div class="grid-3">${REVIEWS.slice(0, 3).map(r => `
        <article class="card review-card">
          <p class="rating">${r.rating} / 5</p>
          <p style="margin-block:.7rem">“${escapeHtml(r.comment)}”</p>
          <strong>${escapeHtml(r.guestName)}</strong>
        </article>`).join("")}</div>`
    : `<div class="empty-state">
         <h3>Guest reviews will appear here</h3>
         <p>We only publish genuine feedback from completed stays, so this space stays empty until our first guests have stayed and shared their experience.</p>
       </div>`;
}

/* Recently viewed */
const recentIds = StorageService.getRecentlyViewed();
const recent = recentIds.map(id => ApartmentService.getById(id)).filter(Boolean);
const recentSection = qs("#recent-section");
if (recentSection && recent.length) {
  recentSection.hidden = false;
  qs("#recent-grid").innerHTML = propertyGridHTML(recent.slice(0, 3));
}
