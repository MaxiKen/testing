import { qs, qsa, escapeHtml, getParam, pageUrl, assetUrl, todayISO, nightsBetween } from "../utils/helpers.js";
import { ApartmentService } from "../services/apartment-service.js";
import { LocationService } from "../services/location-service.js";
import { AvailabilityService } from "../services/availability-service.js";
import { ActivityService } from "../services/activity-service.js";
import { StorageService } from "../services/storage-service.js";
import { AMENITIES } from "../data/amenities.js";
import { REVIEWS } from "../data/reviews.js";
import { propertyGridHTML } from "../components/property-card.js";
import { openLightbox } from "../components/gallery.js";
import { renderCalendar } from "../components/calendar.js";
import { formatPrice, formatDate, plural } from "../utils/formatters.js";
import { toast } from "../components/notifications.js";
import { videoHTML } from "../components/video-embed.js";
import { CONFIG } from "../config.js";
import { gateApartmentsPage } from "../components/data-state.js";
import { onPage, onPageTeardown } from "../utils/page-scope.js";

/* The apartment is looked up in the live inventory, so this runs once
   /api/apartments answers: a spinner (already in the HTML) while it is on its
   way, "try again" if it fails — never "Apartment not found" just because the
   request had not finished yet. */
function initDetails() {
const root = qs("#details-root");
const apartment = ApartmentService.getBySlug(getParam("slug")) || ApartmentService.getById(getParam("id"));

if (!apartment) {
  root.innerHTML = `<div class="container section"><div class="empty-state">
    <h3>Apartment not found</h3>
    <p>This apartment may have been removed, or the link is incorrect.</p>
    <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Browse all apartments</a>
  </div></div>`;
} else {
  const a = apartment;
  const location = LocationService.getById(a.locationId);
  /* An apartment was opened: the owner wants to see which ones get looked at. */
  ActivityService.view(a);
  document.title = `${a.name} — ${a.neighbourhood}, ${a.city} | ${CONFIG.businessName}`;
  qs('meta[name="description"]')?.setAttribute("content",
    `${a.propertyType} in ${a.neighbourhood}, ${a.city}. Sleeps ${a.maxGuests}. ${formatPrice(a.pricePerNight)} per night.`);

  /* Structured data (general Apartment schema; no rich-result claims) */
  const ld = document.createElement("script");
  ld.type = "application/ld+json";
  ld.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "Apartment",
    name: a.name, description: a.description,
    address: { "@type": "PostalAddress", addressLocality: a.city, addressRegion: a.state, addressCountry: a.country },
    numberOfBedrooms: a.bedrooms, numberOfBathroomsTotal: a.bathrooms,
    occupancy: { "@type": "QuantitativeValue", maxValue: a.maxGuests } });
  document.head.append(ld);

  const saved = StorageService.isWishlisted(a.id);
  const bedroomsLabel = a.bedrooms === 0 ? "Studio" : plural(a.bedrooms, "bedroom");
  const amenityGroups = {};
  a.amenities.forEach(id => {
    const item = AMENITIES[id]; if (!item) return;
    (amenityGroups[item.category] ||= []).push(item.label);
  });
  const aptReviews = REVIEWS.filter(r => r.apartmentId === a.id);
  const similar = ApartmentService.similar(a);

  root.innerHTML = `<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="../index.html">Home</a> <span>›</span>
      <a href="${pageUrl("apartments.html")}">Apartments</a> <span>›</span>
      ${location ? `<a href="${pageUrl("location-details.html")}?slug=${location.slug}">${escapeHtml(location.name)}</a> <span>›</span>` : ""}
      <span aria-current="page">${escapeHtml(a.name)}</span>
    </nav>

    <div class="flex-between" style="align-items:start">
      <div>
        <h1 style="font-size:clamp(1.8rem,4vw,2.6rem)">${escapeHtml(a.name)}</h1>
        <p style="margin-top:.4rem">${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}, ${escapeHtml(a.state)}
          · ${escapeHtml(a.propertyType)} · ${bedroomsLabel} · ${plural(a.bathrooms, "bathroom")} · Sleeps ${a.maxGuests}
          ${a.rating ? ` · <span class="rating">${a.rating} (${a.reviewCount} reviews)</span>` : ""}</p>
      </div>
      <div style="display:flex;gap:.6rem;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" data-wishlist="${a.id}" id="save-btn">${saved ? "♥ Saved" : "♡ Save"}</button>
        <button class="btn btn-outline btn-sm" data-share>Share</button>
      </div>
    </div>

    <div class="apt-gallery" style="margin-top:1.4rem">
      ${a.images?.length ? `
        <img class="apt-gallery-main" data-gallery="0" src="${assetUrl(a.images[0].src)}" alt="${escapeHtml(a.images[0].alt)}">
        ${a.images.length > 1 ? `<div class="apt-gallery-thumbs">
          ${a.images.slice(1, 5).map((im, i) => {
            const extra = (i === 3 && a.images.length > 5) ? a.images.length - 5 : 0;
            return `<button type="button" class="apt-gallery-thumb" data-gallery="${i + 1}" aria-label="View photo ${i + 2}">
              <img src="${assetUrl(im.src)}" alt="${escapeHtml(im.alt)}" loading="lazy">
              ${extra > 0 ? `<span class="apt-gallery-more">+${extra}</span>` : ""}
            </button>`;
          }).join("")}
        </div>` : ""}`
      : `<div class="empty-state"><h3>Photos coming soon</h3></div>`}
    </div>

    <div class="details-layout" style="margin-top:2rem">
      <div>
        <section class="details-section" style="padding-top:0">
          <h2>About this apartment</h2>
          <p>${escapeHtml(a.description)}</p>
          ${a.highlights?.length ? `<ul class="amenity-grid" style="margin-top:1.2rem">
            ${a.highlights.map(h => `<li class="amenity">${escapeHtml(h)}</li>`).join("")}</ul>` : ""}
        </section>

        ${a.videos?.length ? `<section class="details-section">
          <h2>Video tour</h2>
          ${a.videos.map(v => `<div style="margin-bottom:1.2rem">
            ${videoHTML({ src: v.src, title: v.title || `${a.name} video tour`, poster: v.poster || a.images[0]?.src || "" })}
            <p class="small" style="margin-top:.5rem">${escapeHtml(v.title || "Apartment video")}</p></div>`).join("")}
        </section>` : ""}

        <section class="details-section">
          <h2>Sleeping arrangements</h2>
          <div class="sleep-grid">
            ${a.beds.map(b => `<div class="card info-card"><h3 style="font-size:1.05rem">${escapeHtml(b.room)}</h3>
              <p>${b.count} × ${escapeHtml(b.type)}</p></div>`).join("")}
          </div>
          <p style="margin-top:1rem">Maximum occupancy: <strong>${a.maxGuests} guests</strong>.</p>
        </section>

        <section class="details-section">
          <h2>Amenities</h2>
          ${Object.entries(amenityGroups).map(([cat, items]) => `
            <h3 style="font-size:1.05rem;margin-block:1rem .6rem">${escapeHtml(cat)}</h3>
            <ul class="amenity-grid">${items.map(i => `<li class="amenity">${escapeHtml(i)}</li>`).join("")}</ul>`).join("")}
        </section>

        <section class="details-section" id="calendar-section">
          <h2>Availability</h2>
          <p class="form-note" id="availability-note" role="status" aria-live="polite">Checking live availability…</p>
          <div id="calendar-slot"></div>
        </section>

        <section class="details-section">
          <h2>Location</h2>
          <p><strong>${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}, ${escapeHtml(a.state)}, ${escapeHtml(a.country)}</strong></p>
          ${location ? `<p style="margin-top:.6rem">${escapeHtml(location.description)}</p>
            ${location.landmarks?.length ? `<h3 style="font-size:1.05rem;margin-block:1rem .5rem">Nearby</h3>
              <ul class="amenity-grid">${location.landmarks.map(l => `<li class="amenity">${escapeHtml(l)}</li>`).join("")}</ul>` : ""}` : ""}
          <div class="map-placeholder map-link-card" style="margin-top:1.2rem">
            <div><strong>${escapeHtml(CONFIG.address)}</strong><p>Open the location in Google Maps for directions.</p>
            <a class="btn btn-primary" href="${a.lat != null && a.lng != null ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.lat + "," + a.lng)}` : escapeHtml(CONFIG.mapsUrl)}" target="_blank" rel="noopener">Open in Google Maps</a></div>
          </div>
          ${Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng)) && a.lat !== null && a.lng !== null && a.lat !== "" && a.lng !== "" ? `
            <div style="margin-top:1rem;border-radius:12px;overflow:hidden;border:1px solid var(--color-border)">
              <iframe title="Apartment location map" width="100%" height="280" style="border:0;display:block" loading="lazy"
                src="https://maps.google.com/maps?q=${Number(a.lat)},${Number(a.lng)}&z=16&output=embed"></iframe>
            </div>` : ""}
        </section>

        <details class="details-collapsible">
          <summary>House rules</summary>
          <dl class="kv">
            <dt>Check-in</dt><dd>From ${escapeHtml(a.checkInTime)}</dd>
            <dt>Check-out</dt><dd>By ${escapeHtml(a.checkOutTime)}</dd>
            <dt>Smoking</dt><dd>${escapeHtml(a.houseRules.smoking)}</dd>
            <dt>Pets</dt><dd>${escapeHtml(a.houseRules.pets)}</dd>
            <dt>Parties</dt><dd>${escapeHtml(a.houseRules.parties)}</dd>
            <dt>Noise</dt><dd>${escapeHtml(a.houseRules.noise)}</dd>
            <dt>Maximum guests</dt><dd>${a.maxGuests}</dd>
            <dt>Identification</dt><dd>${escapeHtml(a.houseRules.idRequired)}</dd>
            <dt>Cancellation</dt><dd>${escapeHtml(a.cancellationPolicy)}</dd>
          </dl>
        </details>

        <details class="details-collapsible" ${aptReviews.length ? "open" : ""}>
          <summary>Guest reviews (${aptReviews.length})</summary>
          ${aptReviews.length ? aptReviews.map(r => `
            <article class="card review-card" style="margin-bottom:1rem">
              <p class="rating">${r.rating} / 5</p>
              <p style="margin-block:.6rem">“${escapeHtml(r.comment)}”</p>
              <strong>${escapeHtml(r.guestName)}</strong> <span class="muted small">${formatDate(r.date)}</span>
            </article>`).join("")
          : `<div class="empty-state"><h3>No reviews yet</h3>
             <p>Reviews from genuine completed stays will appear here.</p></div>`}
        </details>
      </div>

      <aside class="booking-card" aria-label="Booking panel">
        <div class="flex-between">
          <span class="price" style="font-size:1.3rem">${formatPrice(a.pricePerNight)} <span>/ night</span></span>
          ${a.discountPercent ? `<span class="badge badge-success">${a.discountPercent}% off</span>` : ""}
        </div>
        <div class="form-grid">
          <div class="field"><label for="bk-checkin">Check-in</label>
            <input id="bk-checkin" type="date" min="${todayISO()}"></div>
          <div class="field"><label for="bk-checkout">Check-out</label>
            <input id="bk-checkout" type="date" min="${todayISO()}"></div>
        </div>
        <div class="field"><label for="bk-guests">Guests</label>
          <select id="bk-guests">${Array.from({ length: a.maxGuests }, (_, i) =>
            `<option value="${i + 1}" ${i + 1 === Math.min(2, a.maxGuests) ? "selected" : ""}>${i + 1} guest${i ? "s" : ""}</option>`).join("")}
          </select></div>
        <div class="price-lines" id="price-lines"></div>
        <button class="btn btn-outline btn-block" id="check-availability">Check availability</button>
        <a class="btn btn-primary btn-block" id="book-now" data-no-spa href="${pageUrl("booking.html")}?slug=${encodeURIComponent(a.slug)}">Book now</a>
        <p class="form-note" style="text-align:center">No online payment is charged until your stay is confirmed.</p>
      </aside>
    </div>

    ${similar.length ? `<section class="section" style="padding-bottom:0">
      <div class="section-head"><div><p class="eyebrow">Keep looking</p><h2>Similar apartments</h2></div></div>
      <div class="property-grid">${propertyGridHTML(similar)}</div>
    </section>` : ""}
  </div>`;

  /* Gallery */
  qsa("[data-gallery]").forEach(img => img.onclick = () => openLightbox(a.images, +img.dataset.gallery));
  qs("#view-photos")?.addEventListener("click", () => openLightbox(a.images, 0));
  /* One wishlist handler for this page, removed when the guest leaves instead
     of surviving into the next page. */
  onPage(document, "wishlist-changed", () => {
    const btn = qs("#save-btn");
    if (btn) btn.textContent = StorageService.isWishlisted(a.id) ? "♥ Saved" : "♡ Save";
  });

  /* Booking panel + calendar stay in sync */
  const inEl = qs("#bk-checkin"), outEl = qs("#bk-checkout"), guestsEl = qs("#bk-guests");
  inEl.value = getParam("checkIn"); outEl.value = getParam("checkOut");
  if (getParam("guests")) guestsEl.value = Math.min(+getParam("guests"), a.maxGuests);

  function renderQuote() {
    const nights = inEl.value && outEl.value ? nightsBetween(inEl.value, outEl.value) : 0;
    const q = ApartmentService.quote(a, Math.max(nights, 0));
    qs("#price-lines").innerHTML = nights > 0 ? `
      <div><span>${formatPrice(q.nightly)} × ${plural(nights, "night")}</span><span>${formatPrice(q.subtotal)}</span></div>
      ${q.discount ? `<div><span>Discount (${a.discountPercent}%)</span><span>−${formatPrice(q.discount)}</span></div>` : ""}
      ${q.cleaning ? `<div><span>Cleaning fee</span><span>${formatPrice(q.cleaning)}</span></div>` : ""}
      ${q.deposit ? `<div><span>Refundable deposit (payable separately)</span><span>${formatPrice(q.deposit)}</span></div>` : ""}
      <div class="price-total"><span>Estimated total</span><span>${formatPrice(q.total)}</span></div>`
      : `<p class="form-note">Select check-in and check-out dates to see the total price.</p>`;
    syncBookLinks();
    return nights;
  }
  function drawCalendar() {
    renderCalendar(qs("#calendar-slot"), { apartment: a,
      checkIn: inEl.value, checkOut: outEl.value,
      onChange: ({ checkIn, checkOut }) => { inEl.value = checkIn; outEl.value = checkOut; renderQuote(); } });
  }
  [inEl, outEl].forEach(el => el.addEventListener("change", () => { drawCalendar(); renderQuote(); }));
  guestsEl?.addEventListener("change", () => syncBookLinks());
  drawCalendar(); renderQuote();

  /* Live availability — admin-blocked nights plus confirmed bookings — is the
     same data the booking endpoint checks, so the calendar can no longer offer
     a night the server would refuse. */
  const availabilityNote = qs("#availability-note");
  AvailabilityService.load(a.id).then(result => {
    if (result.ok) {
      if (availabilityNote) availabilityNote.hidden = true;
    } else if (availabilityNote) {
      availabilityNote.hidden = false;
      availabilityNote.textContent = "Live availability could not be checked just now — your dates are confirmed again when you book.";
    }
    drawCalendar();
    renderQuote();
  });

  /* Always judge dates against a fresh answer, not against whatever happened to
     be cached when the page opened. */
  async function ensureLive() {
    if (AvailabilityService.hasFreshData(a)) return true;
    const result = await AvailabilityService.load(a.id);
    return result.ok;
  }

  async function validateDates() {
    if (!inEl.value || !outEl.value) {
      toast("Please select check-in and check-out dates.");
      qs("#calendar-section").scrollIntoView({ behavior: "smooth" });
      return false;
    }
    const live = await ensureLive();
    const check = AvailabilityService.check(a, inEl.value, outEl.value);
    if (!check.available) { toast(check.reason || "Those dates are unavailable."); return false; }
    if (!live) toast("We could not re-check availability — your dates are confirmed when you book.");
    return true;
  }

  qs("#check-availability").onclick = async () => {
    if (await validateDates()) {
      toast(`Good news — ${plural(nightsBetween(inEl.value, outEl.value), "night")} available for these dates.`);
    }
  };

  /* Both Book buttons (booking panel + fixed mobile bar) carry the currently
     selected dates and guest count. Their hrefs are kept in sync on every
     calendar/input change, so the dates transfer even if a click handler
     never runs; the click handler only adds a best-effort live availability
     check and must never dead-end silently (previously a slow or failed
     re-check left the panel button apparently doing nothing, while the
     mobile bar navigated without the dates). */
  function bookUrl() {
    const params = new URLSearchParams({ slug: a.slug });
    if (guestsEl?.value) params.set("guests", guestsEl.value);
    if (inEl?.value) params.set("checkIn", inEl.value);
    if (outEl?.value) params.set("checkOut", outEl.value);
    return `${pageUrl("booking.html")}?${params}`;
  }
  function syncBookLinks() {
    const url = bookUrl();
    ["#book-now", "#mobile-book"].forEach(sel => { const el = qs(sel); if (el) el.href = url; });
  }
  async function goBook(e) {
    e.preventDefault();
    syncBookLinks();
    if (inEl.value && outEl.value) {
      let ok = null;
      try {
        /* Race the live re-check: a slow availability response must not make
           the button feel broken. On timeout or error we still go — the
           booking page (and the server) judge the dates again there. Only a
           clear "unavailable" from the check stops the guest, with a toast. */
        ok = await Promise.race([
          validateDates(),
          new Promise(res => setTimeout(() => res(null), 3000)),
        ]);
      } catch { ok = null; }
      if (ok === false) return;
    }
    location.href = bookUrl();
  }
  qs("#book-now").onclick = goBook;

  /* Mobile booking bar */
  document.body.classList.add("has-mobile-bar");
  const bar = document.createElement("div");
  bar.className = "mobile-booking-bar";
  bar.innerHTML = `<span class="price">${formatPrice(a.pricePerNight)} <span>/ night</span></span>
    <a class="btn btn-primary" id="mobile-book" data-no-spa href="${pageUrl("booking.html")}?slug=${encodeURIComponent(a.slug)}">Book now</a>`;
  document.body.append(bar);
  bar.querySelector("#mobile-book").onclick = goBook;
  syncBookLinks();
  onPageTeardown(() => { bar.remove(); document.body.classList.remove("has-mobile-bar"); });
}
}

gateApartmentsPage({
  targets: [qs("#details-root")],
  loading: "Loading apartment…",
  errorTitle: "We could not load this apartment",
  render: initDetails,
});
