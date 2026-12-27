import { escapeHtml, pageUrl, assetUrl } from "../utils/helpers.js";
import { formatPrice, plural } from "../utils/formatters.js";
import { StorageService } from "../services/storage-service.js";
import { sized, responsive } from "../utils/image-size.js";
/* Apartment card with its own photo carousel + thumbnails. */
export function propertyCardHTML(a) {
  const saved = StorageService.isWishlisted(a.id);
  const gallery = (a.images || []).map(im => ({ src: sized(assetUrl(im.src), 640), alt: im.alt || a.name }));
  const img = gallery[0];
  const encodedGallery = encodeURIComponent(JSON.stringify(gallery));
  const bedrooms = a.bedrooms === 0 ? "Studio" : plural(a.bedrooms, "bedroom");
  const detailsUrl = `${pageUrl("apartment-details.html")}?slug=${encodeURIComponent(a.slug)}`;
  return `<article class="property-card" data-card-gallery="${encodedGallery}" data-card-index="0">
    <div class="property-media">
      <a href="${detailsUrl}" aria-label="View ${escapeHtml(a.name)}">${img ? `<img data-card-image src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" loading="lazy" decoding="async"${responsive(img.src, { sizes: "(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw" })}>` : `<div class="empty-state">No photo yet</div>`}</a>
      ${a.featured ? `<span class="badge featured-badge">Featured</span>` : ""}
      ${a.videos?.length ? `<span class="video-badge">▶ Video tour</span>` : ""}
      <button class="wishlist-btn ${saved ? "active" : ""}" data-wishlist="${a.id}" aria-label="${saved ? "Remove from" : "Save to"} wishlist" aria-pressed="${saved}">${saved ? "♥" : "♡"}</button>
      ${gallery.length > 1 ? `<button class="card-photo-nav prev" type="button" data-card-nav="-1" aria-label="Previous photo of ${escapeHtml(a.name)}">‹</button><button class="card-photo-nav next" type="button" data-card-nav="1" aria-label="Next photo of ${escapeHtml(a.name)}">›</button><span class="card-photo-count" data-card-count>1 / ${gallery.length}</span>` : ""}
    </div>
    <div class="property-body">
      <div class="flex-between"><span class="property-location muted">⌖ ${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}</span>${a.rating ? `<span class="rating">${a.rating} (${a.reviewCount})</span>` : `<span class="property-photo-total">${gallery.length} photos</span>`}</div>
      <h3><a href="${detailsUrl}">${escapeHtml(a.name)}</a></h3>
      ${a.highlights?.[0] ? `<p class="property-highlight">${escapeHtml(a.highlights[0])}</p>` : ""}
      <div class="property-meta"><span>${bedrooms}</span><span>${plural(a.bathrooms, "bathroom")}</span><span>Sleeps ${a.maxGuests}</span></div>
      ${gallery.length > 1 ? `<div class="property-thumbs" aria-label="More photos of ${escapeHtml(a.name)}">${gallery.slice(0, 5).map((im, i) => `<button type="button" class="${i === 0 ? "active" : ""}" data-card-thumb="${i}" aria-label="Show photo ${i + 1} of ${escapeHtml(a.name)}"><img src="${escapeHtml(sized(im.src, 160))}" alt="" loading="lazy" decoding="async"></button>`).join("")}${gallery.length > 5 ? `<a href="${detailsUrl}" aria-label="View all ${gallery.length} photos">+${gallery.length - 5}</a>` : ""}</div>` : ""}
      <div class="property-foot"><span class="price">${formatPrice(a.pricePerNight)} <span>/ night</span></span><a class="btn btn-outline btn-sm" href="${detailsUrl}">View details</a></div>
    </div>
  </article>`;
}
export const propertyGridHTML = list => list.map(propertyCardHTML).join("");
