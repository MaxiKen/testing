/* Page-scoped event listeners and cleanup.

   The router swaps <main> and re-imports the page's script on every soft
   navigation, so a plain `document.addEventListener(...)` inside a page script
   added another copy of the same handler every time the guest browsed — after a
   few pages, one Escape press or one wishlist tap ran the handler five times.

   `onPage()` binds a listener to the lifetime of the page that is on screen.
   The router opens a scope before each page script runs and closes it when the
   next navigation starts, which removes every listener registered inside it.
   `onPageTeardown()` is for the other kind of page state that has to be undone:
   a class on <body>, an element appended outside <main>, an interval.

   Listeners that must outlive pages (the header, the promo bar, the router
   itself) simply keep using addEventListener: they are set up once. */

let controller = null;
let teardowns = [];

/* Called by the router before a page script is loaded. */
export function beginPageScope() {
  endPageScope();
  controller = new AbortController();
  return controller.signal;
}

/* Open a scope for the page already on screen, without disturbing one that a
   page script has already claimed (import order is not something to rely on). */
export function ensurePageScope() {
  if (!controller) controller = new AbortController();
  return controller.signal;
}

/* Called by the router when leaving the page, and on popstate. */
export function endPageScope() {
  if (!controller) return;
  const current = controller;
  const pending = teardowns;
  controller = null;
  teardowns = [];
  for (const fn of pending) {
    try { fn(); } catch (err) { console.warn(err); }
  }
  /* Abort after the teardowns, so one of them can still undo its own listener. */
  current.abort();
}

/* The scope of the page on screen. On a direct visit nobody has opened one yet,
   so the first page to ask gets a fresh scope — which the router still tears
   down when the guest navigates, exactly like a soft-loaded page. */
export function pageSignal() {
  return ensurePageScope();
}

/* Add a listener that dies with the page. */
export function onPage(target, type, handler, options = {}) {
  if (!target?.addEventListener) return () => {};
  const signal = pageSignal();
  target.addEventListener(type, handler, { ...options, signal });
  return () => target.removeEventListener(type, handler, options);
}

/* Run `fn` when the page is left. */
export function onPageTeardown(fn) {
  if (typeof fn !== "function") return;
  pageSignal(); /* make sure a scope exists to hold the teardown */
  teardowns.push(fn);
}
