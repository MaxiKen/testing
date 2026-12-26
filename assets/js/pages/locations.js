import { qs, escapeHtml, getParam, pageUrl, assetUrl } from "../utils/helpers.js";
import { CONFIG } from "../config.js";
import { LocationService } from "../services/location-service.js";
import { ApartmentService } from "../services/apartment-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { renderPagination, paginate } from "../components/pagination.js";
import { gateApartmentsPage } from "../components/data-state.js";

/* Both blocks are derived from the live apartment list, so they render after
   the shared /api/apartments request settles: spinner, then content — or a
   "try again" panel. An individual location page used to answer "Location not
   found" whenever the request had merely not finished yet. */
function initLocations() {
  /* Directory page — derived live from Postgres apartments */
  const directory = qs("#locations-directory");
  if (directory) {
    const allApts = ApartmentService.getAll();
    const grouped = new Map();
    for (const a of allApts) {
      const name = (a.neighbourhood || a.city || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!grouped.has(key)) {
        grouped.set(key, {
          name,
          city: a.city || "Abuja",
          image: a.images?.[0]?.src || "",
          count: 0,
          lat: a.lat ?? null,
          lng: a.lng ?? null,
        });
      }
      const g = grouped.get(key);
      g.count++;
      if (!g.image && a.images?.[0]?.src) g.image = a.images[0].src;
    }
    const locations = [...grouped.values()];
    directory.innerHTML = locations.length ? locations.map(l => `
      <article class="location-card">
        ${l.image ? `<img src="${assetUrl(l.image)}" alt="${escapeHtml(l.name)}, ${escapeHtml(l.city)}" loading="lazy">` : ""}
        <div class="location-card-body">
          <h3>${escapeHtml(l.name)}</h3>
          <p>${escapeHtml(l.city)}</p>
          <p>${l.count} apartment${l.count === 1 ? "" : "s"} available</p>
          <div class="location-card-actions"><a class="btn btn-white btn-sm" href="${pageUrl("apartments.html")}?q=${encodeURIComponent(l.name)}">Explore</a>${l.lat != null && l.lng != null ? `<a class="btn btn-outline btn-sm location-map-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.lat + "," + l.lng)}" target="_blank" rel="noopener">Google Maps</a>` : ""}</div>
        </div>
      </article>`).join("")
      : `<div class="empty-state"><h3>No locations yet</h3><p>Locations appear here once apartments are available in them.</p></div>`;
  }

  /* Individual location page — generated from the dataset,
     no new HTML file needed when a location is added. */
  const root = qs("#location-root");
  if (root) {
    const loc = LocationService.getBySlug(getParam("slug")) || LocationService.getById(getParam("id"));
    if (!loc) {
      root.innerHTML = `<div class="container section"><div class="empty-state">
        <h3>Location not found</h3><p>Browse our current locations instead.</p>
        <a class="btn btn-primary" href="${pageUrl("locations.html")}">All locations</a></div></div>`;
    } else {
      document.title = `Shortlet apartments in ${loc.name}, ${loc.city} | ${CONFIG.businessName}`;
      const state = { query: "", guests: "", sort: "recommended", page: 1, pageSize: CONFIG.pageSize };
      root.innerHTML = `
        <section class="hero">
          <div class="hero-media"><img src="${assetUrl(loc.image)}" alt="${escapeHtml(loc.name)}, ${escapeHtml(loc.city)}"></div>
          <div class="container hero-inner">
            <p class="eyebrow" style="color:var(--color-secondary)">${escapeHtml(loc.city)}, ${escapeHtml(loc.state)}</p>
            <h1>Stay in ${escapeHtml(loc.name)}</h1>
            <p class="lead">${escapeHtml(loc.description)}</p>
            ${loc.mapsUrl ? `<p style="margin-top:1.2rem"><a class="btn btn-accent" href="${escapeHtml(loc.mapsUrl)}" target="_blank" rel="noopener">Open location in Google Maps</a></p>` : ""}
          </div>
        </section>
        <div class="container section">
          <nav class="breadcrumb" style="padding-top:0" aria-label="Breadcrumb">
            <a href="../index.html">Home</a> <span>›</span>
            <a href="${pageUrl("locations.html")}">Locations</a> <span>›</span>
            <span aria-current="page">${escapeHtml(loc.name)}</span>
          </nav>
          ${loc.landmarks?.length ? `<h2 style="font-size:1.5rem;margin-bottom:1rem">Nearby</h2>
            <ul class="amenity-grid" style="margin-bottom:2.5rem">
              ${loc.landmarks.map(l => `<li class="amenity">${escapeHtml(l)}</li>`).join("")}</ul>` : ""}
          <div class="results-toolbar">
            <h2 style="font-size:1.6rem" id="loc-count"></h2>
            <div style="display:flex;gap:.6rem;flex-wrap:wrap">
              <div class="field"><label class="sr-only" for="loc-search">Search in ${escapeHtml(loc.name)}</label>
                <input id="loc-search" type="search" placeholder="Search apartments…"></div>
              <div class="field"><label class="sr-only" for="loc-guests">Guests</label>
                <select id="loc-guests"><option value="">Any guests</option>
                  ${[1,2,3,4,5,6].map(n => `<option value="${n}">${n}+ guests</option>`).join("")}</select></div>
              <div class="field"><label class="sr-only" for="loc-sort">Sort</label>
                <select id="loc-sort">
                  <option value="recommended">Recommended</option>
                  <option value="price-low">Lowest price</option>
                  <option value="price-high">Highest price</option>
                  <option value="newest">Recently added</option>
                </select></div>
            </div>
          </div>
          <div class="property-grid" id="loc-grid"></div>
          <div id="loc-pagination"></div>
        </div>`;

      function render() {
        const results = ApartmentService.search({ ...state, locationId: loc.id });
        const totalPages = Math.max(1, Math.ceil(results.length / state.pageSize));
        if (state.page > totalPages) state.page = totalPages;
        qs("#loc-count").textContent =
          `${results.length} apartment${results.length === 1 ? "" : "s"} in ${loc.name}`;
        const items = paginate(results, state.page, state.pageSize);
        qs("#loc-grid").innerHTML = items.length ? propertyGridHTML(items)
          : `<div class="empty-state" style="grid-column:1/-1">
               <h3>No apartments match</h3>
               <p>Try a different search, or browse all apartments.</p>
               <a class="btn btn-primary" href="${pageUrl("apartments.html")}">All apartments</a></div>`;
        renderPagination(qs("#loc-pagination"), { page: state.page, totalPages,
          total: results.length, pageSize: state.pageSize,
          onPage: p => { state.page = p; render(); } });
      }
      qs("#loc-search").addEventListener("input", e => { state.query = e.target.value; state.page = 1; render(); });
      qs("#loc-guests").addEventListener("change", e => { state.guests = e.target.value; state.page = 1; render(); });
      qs("#loc-sort").addEventListener("change", e => { state.sort = e.target.value; state.page = 1; render(); });
      render();
    }
  }
}

gateApartmentsPage({
  targets: [qs("#locations-directory"), qs("#location-root")],
  loading: "Loading locations…",
  errorTitle: "We could not load the locations",
  render: initLocations,
});
