/* One newsletter sign-up handler for the whole site.
   The footer form exists on every page and the router re-binds it after a soft
   navigation, so the wiring lives here instead of being duplicated in app.js and
   router.js. Submitting really saves the address (POST /api/newsletter). */
import { toast } from "./notifications.js";
import { fetchJSON } from "../utils/net.js";

export function initNewsletterForms(root = document) {
  root.querySelectorAll("[data-newsletter]").forEach(form => {
    if (form.dataset.newsletterBound === "1") return;
    form.dataset.newsletterBound = "1";

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const input = form.querySelector('input[type="email"]');
      const button = form.querySelector('button[type="submit"]');
      const email = (input?.value || "").trim();
      if (!email) return;

      const label = button?.textContent;
      if (button) { button.disabled = true; button.textContent = "Joining…"; }
      try {
        /* Bounded, and never retried: one sign-up per press. */
        const data = await fetchJSON("/api/newsletter", {
          method: "POST",
          timeout: 15000,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, source: location.pathname }),
        });
        toast(data.alreadySubscribed
          ? "You're already on the list — we'll be in touch."
          : "Thanks for joining! We'll keep you updated with new stays and offers.");
        form.reset();
      } catch (err) {
        toast(err.message || "Could not join right now. Please try again.");
      } finally {
        if (button) { button.disabled = false; button.textContent = label; }
      }
    });
  });
}
