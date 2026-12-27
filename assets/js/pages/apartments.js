import { qs, qsa, escapeHtml, getParam, debounce, pageUrl } from "../utils/helpers.js";
import { CONFIG } from "../config.js";
import { ApartmentService } from "../services/apartment-service.js";
import { LocationService } from "../services/location-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { searchBarHTML, initSearchForms } from "../components/search.js";
import { renderPagination, paginate } from "../components/pagination.js";
import { amenityCheckboxesHTML, typeCheckboxesHTML } from "../components/filters.js";
import { formatPrice } from "../utils/formatters.js";
import { AvailabilityService } from "../services/availability-service.js";
import { ActivityService } from "../services/activity-service.js";
import { gateApartmentsPage } from "../components/data-state.js";
import { onPage, onPageTeardown } from "../utils/page-scope.js";

/* Everything here reads the live inventory — price bounds, filter options,
   the results — so it runs once /api/apartments has answered. Until then the
   grid shows a spinner; if the request fails it shows "try again" instead of
   "No apartments match those filters". */
function initApartments() {
  const priceBounds = ApartmentService.priceRange();
  const state = {
    query: getParam("q"), locationId: getParam("locationId"),
    city: "", state: "", neighbourhood: "",
    minPrice: "", maxPrice: "", types: [], bedrooms: [], bathrooms: "",
    guests: getParam("guests") || "", amenities: [],
    featured: false, verified: false, familyFriendly: false, petFriendly: false, specialOffer: false,
    checkIn: getParam("checkIn"), checkOut: getParam("checkOut"),
    sort: "recommended", page: 1, pageSize: CONFIG.pageSize
  };

  /* Search bar (prefilled from homepage search) */
  qs("#search-slot").innerHTML = searchBarHTML({ compact: true,
    values: { q: state.query, checkIn: state.checkIn, checkOut: state.checkOut, guests: state.guests } });
  initSearchForms();

  /* Build filter options from live inventory — new locations,
     cities and neighbourhoods appear here automatically. */
  const all = ApartmentService.getAll();
  const unique = key => [...new Set(all.map(a => a[key]).filter(Boolean))].sort();
  const fillSelect = (id, values, allLabel) => {
    qs(id).innerHTML = `<option value="">${allLabel}</option>` +
      values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  };
  qs("#filter-location").innerHTML = `<option value="">All locations</option>` +
    LocationService.getBookable().map(l =>
      `<option value="${l.id}" ${state.locationId === l.id ? "selected" : ""}>${escapeHtml(l.name)}, ${escapeHtml(l.city)} (${l.apartmentCount})</option>`).join("");
  fillSelect("#filter-city", unique("city"), "All cities");
  fillSelect("#filter-state", unique("state"), "All states");
  fillSelect("#filter-neighbourhood", unique("neighbourhood"), "All neighbourhoods");
  qs("#filter-types").innerHTML = typeCheckboxesHTML();
  qs("#filter-amenities").innerHTML = amenityCheckboxesHTML();
  qs("#filter-guests").value = state.guests;
  const range = qs("#price-range");
  range.min = priceBounds.min; range.max = priceBounds.max; range.step = 5000; range.value = priceBounds.max;
  qs("#price-range-label").textContent = `Up to ${formatPrice(priceBounds.max)}`;

  function readFilters() {
    state.locationId = qs("#filter-location").value;
    state.city = qs("#filter-city").value;
    state.state = qs("#filter-state").value;
    state.neighbourhood = qs("#filter-neighbourhood").value;
    state.minPrice = qs("#price-min").value;
    state.maxPrice = qs("#price-max").value;
    state.types = qsa("[name=type]:checked").map(i => i.value);
    state.bedrooms = qsa("[name=bedrooms]:checked").map(i => +i.value);
    state.bathrooms = qs("#filter-bathrooms").value;
    state.guests = qs("#filter-guests").value;
    state.amenities = qsa("[name=amenity]:checked").map(i => i.value);
    ["featured","verified","familyFriendly","petFriendly","specialOffer"].forEach(k => {
      state[k] = qs(`#filter-${k}`).checked;
    });
  }

  function activeChips() {
    const chips = [];
    const add = (label, clear) => chips.push({ label, clear });
    if (state.query) add(`“${state.query}”`, () => { state.query = ""; });
    if (state.checkIn && state.checkOut) add(`${state.checkIn} → ${state.checkOut}`, () => { state.checkIn = state.checkOut = ""; });
    if (state.locationId) add(LocationService.getById(state.locationId)?.name || "Location",
      () => { qs("#filter-location").value = ""; });
    if (state.city) add(state.city, () => qs("#filter-city").value = "");
    if (state.state) add(state.state, () => qs("#filter-state").value = "");
    if (state.neighbourhood) add(state.neighbourhood, () => qs("#filter-neighbourhood").value = "");
    if (state.minPrice) add(`From ${formatPrice(+state.minPrice)}`, () => qs("#price-min").value = "");
    if (state.maxPrice) add(`Up to ${formatPrice(+state.maxPrice)}`, () => { qs("#price-max").value = ""; range.value = priceBounds.max; });
    state.types.forEach(t => add(t, () => qsa("[name=type]").forEach(i => { if (i.value === t) i.checked = false; })));
    state.bedrooms.forEach(b => add(b === 0 ? "Studio" : b >= 4 ? "4+ bedrooms" : `${b} bedroom${b > 1 ? "s" : ""}`,
      () => qsa("[name=bedrooms]").forEach(i => { if (+i.value === b) i.checked = false; })));
    if (state.bathrooms) add(`${state.bathrooms}+ bathrooms`, () => qs("#filter-bathrooms").value = "");
    if (state.guests) add(`${state.guests}+ guests`, () => qs("#filter-guests").value = "");
    state.amenities.forEach(id => add(id, () => qsa("[name=amenity]").forEach(i => { if (i.value === id) i.checked = false; })));
    [["featured","Featured"],["verified","Verified"],["familyFriendly","Family-friendly"],
     ["petFriendly","Pet-friendly"],["specialOffer","Special offers"]]
      .forEach(([k, label]) => { if (state[k]) add(label, () => qs(`#filter-${k}`).checked = false); });
    return chips;
  }

  /* A search is logged once the guest stops fiddling: filters arrive one
     checkbox at a time, and the log should read "Searched “mabushi” · type=Studio"
     rather than six separate lines. Nothing is logged for an untouched page. */
  let searchTimer = 0;
  let lastLogged = "";
  function logSearch() {
    const filters = {
      location: state.locationId, city: state.city, neighbourhood: state.neighbourhood,
      type: state.types, bedrooms: state.bedrooms, bathrooms: state.bathrooms,
      guests: state.guests, amenities: state.amenities,
      minPrice: state.minPrice, maxPrice: state.maxPrice, sort: state.sort === "recommended" ? "" : state.sort,
      checkIn: state.checkIn, checkOut: state.checkOut,
    };
    const hasFilters = Object.values(filters).some(value =>
      value !== "" && value != null && !(Array.isArray(value) && value.length === 0));
    if (!state.query && !hasFilters) return;

    const signature = `${state.query}|${JSON.stringify(filters)}`;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (signature === lastLogged) return;
      lastLogged = signature;
      ActivityService.search(state.query, filters);
    }, 1200);
  }

  function render() {
    readFilters();
    logSearch();
    const results = ApartmentService.search(state);
    const totalPages = Math.max(1, Math.ceil(results.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    qs("#result-count").textContent =
      `${results.length} apartment${results.length === 1 ? "" : "s"} found`;
    const pageItems = paginate(results, state.page, state.pageSize);
    /* Two different truths: nothing in the collection yet, or nothing that
       matches what the guest asked for. */
    const nothingAtAll = ApartmentService.getAll().length === 0;
    qs("#apartments-grid").innerHTML = pageItems.length ? propertyGridHTML(pageItems)
      : nothingAtAll
        ? `<div class="empty-state" style="grid-column:1/-1">
             <h3>Apartments coming soon</h3>
             <p>We are preparing our first stays. <a class="text-link" href="${pageUrl("contact.html")}">Message us</a> and we will let you know the moment they are live.</p>
           </div>`
        : `<div class="empty-state" style="grid-column:1/-1">
             <h3>No apartments match those filters</h3>
             <p>Try widening your price range, removing an amenity, or clearing all filters.</p>
             <button class="btn btn-primary" data-clear-all>Clear all filters</button>
           </div>`;
    renderPagination(qs("#pagination"), { page: state.page, totalPages,
      total: results.length, pageSize: state.pageSize,
      onPage: p => { state.page = p; render(); window.scrollTo({ top: 0, behavior: "smooth" }); } });
    const chips = activeChips();
    qs("#chips").innerHTML = chips.map((c, i) =>
      `<span class="chip">${escapeHtml(c.label)}<button type="button" data-chip="${i}" aria-label="Remove filter ${escapeHtml(c.label)}">✕</button></span>`).join("")
      + (chips.length ? `<button class="text-link" type="button" data-clear-all>Clear all</button>` : "");
    qs("#chips").querySelectorAll("[data-chip]").forEach(b => b.onclick = () => {
      chips[+b.dataset.chip].clear(); state.page = 1; render();
    });
    qsa("[data-clear-all]").forEach(b => b.onclick = clearAll);

    /* With dates chosen, availability is part of the filter — and it comes from
       the server. Prime the ids the guest is looking at, then draw once more so
       taken nights actually remove results (and free ones come back). */
    primeAvailability();
  }

  let availabilityPrimed = false;
  async function primeAvailability() {
    if (availabilityPrimed || !state.checkIn || !state.checkOut) return;
    availabilityPrimed = true;
    const candidates = ApartmentService.search({ ...state, checkIn: "", checkOut: "" }).map(a => a.id);
    if (!candidates.length) return;
    const result = await AvailabilityService.loadMany(candidates);
    if (result.loaded?.length) render();
  }
  function clearAll() {
    qs("#filters-form").reset();
    state.query = ""; state.checkIn = ""; state.checkOut = "";
    range.value = priceBounds.max;
    qs("#price-range-label").textContent = `Up to ${formatPrice(priceBounds.max)}`;
    state.page = 1; render();
  }

  qs("#filters-form").addEventListener("change", () => { state.page = 1; render(); });
  qs("#filters-form").addEventListener("input", debounce(() => { state.page = 1; render(); }, 350));
  range.addEventListener("input", () => {
    qs("#price-max").value = range.value;
    qs("#price-range-label").textContent = `Up to ${formatPrice(+range.value)}`;
  });
  qs("#sort-select").addEventListener("change", e => { state.sort = e.target.value; state.page = 1; render(); });
  qs("#page-size").addEventListener("change", e => { state.pageSize = +e.target.value; state.page = 1; render(); });
  qs("#clear-filters").addEventListener("click", clearAll);
  const filtersPanel = qs("#filters");
  const filtersToggle = qs("#filters-toggle");
  /* The backdrop lives outside <main>, so a page swap would leave it behind
     (one more every visit). Clear any leftover and take this one away again
     when the guest leaves. */
  qsa(".filters-backdrop").forEach(el => el.remove());
  const filtersBackdrop = document.createElement("button");
  filtersBackdrop.type = "button"; filtersBackdrop.className = "filters-backdrop";
  filtersBackdrop.setAttribute("aria-label", "Close filters"); document.body.append(filtersBackdrop);
  onPageTeardown(() => {
    filtersBackdrop.remove();
    document.body.classList.remove("filters-open");
  });
  function setFiltersOpen(open) { filtersPanel.classList.toggle("open", open); filtersBackdrop.classList.toggle("open", open); document.body.classList.toggle("filters-open", open); filtersToggle.setAttribute("aria-expanded", String(open)); }
  filtersToggle.setAttribute("aria-expanded", "false");
  filtersToggle.addEventListener("click", () => setFiltersOpen(true));
  qs("#filters-close").addEventListener("click", () => setFiltersOpen(false));
  filtersBackdrop.addEventListener("click", () => setFiltersOpen(false));
  onPage(document, "keydown", e => { if (e.key === "Escape") setFiltersOpen(false); });
  render();
}

gateApartmentsPage({
  targets: [qs("#apartments-grid")],
  loading: "Loading apartments…",
  errorTitle: "We could not load the apartments",
  render: initApartments,
});
