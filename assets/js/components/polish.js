/* Accessibility labels and WhatsApp hand-off (until a backend is connected). */

let n = 0;
function linkLabels() {
  document.querySelectorAll("label:not([for])").forEach(label => {
    if (label.control) return;
    const field = label.parentElement.querySelector("input,select,textarea");
    if (!field) return;
    field.id ||= `field-${++n}`;
    label.htmlFor = field.id;
  });
}
linkLabels();
new MutationObserver(linkLabels).observe(document.body, { childList: true, subtree: true });
