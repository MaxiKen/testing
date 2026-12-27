/* Small accessibility polish that every page gets.

   It used to also add a "send your request on WhatsApp" button to the booking
   receipt, built from a copy of the booking kept in this browser. Bookings are
   only in Postgres now, and the owner is notified from the booking flow itself,
   so that second, browser-shaped copy is gone. */

let n = 0;
function linkLabels() {
  document.querySelectorAll("label:not([for])").forEach(label => {
    if (label.control) return;
    const field = label.parentElement?.querySelector("input,select,textarea");
    if (!field) return;
    field.id ||= `field-${++n}`;
    label.htmlFor = field.id;
  });
}

linkLabels();
new MutationObserver(linkLabels).observe(document.body, { childList: true, subtree: true });
