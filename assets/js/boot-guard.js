/* Boot guard — deliberately a plain (non-module) script.
   The page's module scripts wait on the apartment list before they render the
   header, footer and content. If that request stalls, the modules never run, so
   a rescue defined inside them can never fire. This tiny script has no imports
   and no dependencies, so it always runs, and it is the last line of defence:
   after a few seconds it swaps a stuck "Loading…" placeholder for a card with a
   retry button instead of leaving the visitor on a blank page. */
(function () {
  var START = Date.now();
  var FIRED = false;
  var FIRST_LOOK = 12000;   // how long a normal page gets before we look
  var MAX_WAIT = 45000;     // hard ceiling, even if the data keeps saying "loading"

  function card() {
    return '<div class="container section"><div class="empty-state load-error">' +
      '<h3>This page did not finish loading</h3>' +
      '<p>Something interrupted it — your connection is probably fine. One more try usually sorts it out.</p>' +
      '<div class="load-error-actions">' +
      '<button type="button" class="btn btn-primary" data-boot-retry>Try again</button>' +
      '<a class="btn btn-outline" href="/pages/apartments.html">Browse apartments</a>' +
      '</div></div></div>';
  }

  function rescue(reason) {
    if (FIRED) return;
    var stuck = document.querySelector(".page-loading");
    var main = document.querySelector("main");
    var host = stuck ? (stuck.parentElement || stuck)
      : (main && !main.textContent.trim() ? main : null);   // nothing rendered at all
    if (!host) return;                       // page rendered: nothing to rescue
    FIRED = true;
    host.innerHTML = card();
    try { console.warn("Page did not finish loading:", reason || "timeout"); } catch (e) {}
  }

  function retry(button) {
    if (button.getAttribute("data-busy")) return;
    button.setAttribute("data-busy", "1");
    button.disabled = true;
    button.textContent = "Trying again…";
    window.location.reload();
  }

  document.addEventListener("click", function (e) {
    var button = e.target && e.target.closest && e.target.closest("[data-boot-retry]");
    if (!button) return;
    e.preventDefault();
    retry(button);
  });

  /* A real error early in the page load: give the modules a moment to recover
     (a rejected image or a failed tracking call is not a broken page), then
     rescue only if the placeholder is still there. */
  function onError() {
    setTimeout(function () { rescue("script error"); }, 2500);
  }
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onError);

  /* A page that is genuinely still fetching its data is not broken — the data
     layer sets window.MOSPHAT_DATA_STATE to "loading" while it retries. Keep
     looking instead of replacing a page that is about to fill itself in. */
  var timer = 0;
  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(look, delay);
  }

  function look() {
    if (FIRED) return;
    var state = window.MOSPHAT_DATA_STATE;
    var elapsed = Date.now() - START;
    if (state === "loading" && elapsed < MAX_WAIT) {
      schedule(1000);
      return;
    }
    rescue(state === "loading" ? "data never arrived" : "timed out");
  }

  schedule(FIRST_LOOK);

  /* Navigating inside the app starts a fresh page: re-arm. */
  document.addEventListener("spa:navigated", function () {
    FIRED = false;
    START = Date.now();
    schedule(FIRST_LOOK);
  });
})();
