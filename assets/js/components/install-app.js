/* Install-as-app (PWA) helpers shared by the bottom pill in app.js and the
   quiet "keep Mosphat on your phone" note on the profile page. */

const DISMISS_KEY = "mosphat_install_note_hidden_until";
const DISMISS_DAYS = 90;

let deferredPrompt = null;
const promptListeners = new Set();

export function isStandalone() {
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator?.standalone === true ||
    (document.referrer || "").startsWith("android-app://")
  );
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    promptListeners.forEach((fn) => { try { fn(); } catch {} });
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    document.dispatchEvent(new CustomEvent("pwa:installed"));
  });
}

export const canPromptInstall = () => Boolean(deferredPrompt);

export function onInstallAvailable(fn) {
  if (deferredPrompt) fn();
  else promptListeners.add(fn);
}

const ua = () => (navigator.userAgent || "").toLowerCase();

export function platform() {
  const u = ua();
  if (/iphone|ipad|ipod/.test(u) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/android/.test(u)) return "android";
  return "desktop";
}

export function isInAppBrowser() {
  return /(whatsapp|fbav|fban|instagram|tiktok|linkedin|twitter|snapchat|telegram|brave)/.test(ua());
}

/* Chromium-family browsers that can hand the install straight to the operating
   system through the Web App Install API (the beforeinstallprompt event):
   Chrome, Edge, Opera, Samsung Internet, on Android and on desktop. Everywhere
   else — iPhone/iPad (all browsers), Firefox, Safari on a Mac, and in-app
   browsers such as WhatsApp or Instagram — there is no such API, and those are
   the only cases that should get a how-to note instead of an install. */
export function supportsDirectInstall() {
  if (isStandalone()) return false;
  if (isInAppBrowser()) return false;
  if (platform() === "ios") return false;
  const u = ua();
  if (/firefox|fxios/.test(u)) return false;
  const isSafari = /safari/.test(u) && !/chrome|chromium|crios|edg|edgios|opr|opera|samsungbrowser/.test(u);
  if (isSafari) return false;
  return /chrome|chromium|crios|edg|edgios|opr|opera|samsungbrowser|android/.test(u);
}

/* Resolves true once the browser has handed us its install prompt, waiting up
   to `timeout` ms for it. The event can land a moment after the user taps, so
   a tap must never be answered with "not available" while it is still coming. */
function whenInstallAvailable(timeout = 2000) {
  if (deferredPrompt) return Promise.resolve(true);
  if (!supportsDirectInstall()) return Promise.resolve(false);
  return new Promise((resolve) => {
    let timer = 0;
    const finish = (available) => {
      clearTimeout(timer);
      promptListeners.delete(listener);
      resolve(Boolean(available && deferredPrompt));
    };
    const listener = () => finish(true);
    promptListeners.add(listener);
    timer = setTimeout(() => finish(false), timeout);
  });
}

/* Returns "accepted" | "dismissed" | "unavailable".
   Waits briefly for a prompt that is still on its way before giving up. */
export async function promptInstall({ wait = 2000 } = {}) {
  if (!deferredPrompt && wait > 0) await whenInstallAvailable(wait);
  if (!deferredPrompt) return "unavailable";
  const prompt = deferredPrompt;
  deferredPrompt = null;
  try {
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => ({ outcome: "dismissed" }));
    return choice.outcome === "accepted" ? "accepted" : "dismissed";
  } catch {
    return "unavailable";
  }
}

/* One short line for the browsers that have no install API, phrased for the
   browser the visitor is actually holding. */
export function manualInstallHint() {
  const u = ua();
  if (isInAppBrowser()) return "tap ⋮ or Share, choose “Open in browser”, then install there";
  if (platform() === "ios") return "tap Share → Add to Home Screen";
  if (/firefox|fxios/.test(u)) return "Firefox cannot add this site as an app — open it in Chrome or Edge";
  const isSafari = /safari/.test(u) && !/chrome|chromium|crios|edg|edgios|opr|opera|samsungbrowser/.test(u);
  if (isSafari) return "use File → Add to Dock";
  return "open your browser menu (⋮) → Install app";
}

export function platformLabel(key = platform()) {
  return key === "ios" ? "iPhone / iPad" : key === "android" ? "Android phone" : "Computer";
}

/* Plain-language steps — no jargon, one action per line. */
export function installSteps(key = platform()) {
  if (key === "ios") {
    return [
      "Open this page in Safari (on iPhone and iPad, only Safari can add apps to the home screen).",
      "Tap the Share button at the bottom of the screen — the square with an arrow pointing up.",
      "Scroll down the list and tap “Add to Home Screen”.",
      "Tap “Add” in the top corner. The Mosphat icon now sits on your home screen.",
    ];
  }
  if (key === "android") {
    return [
      "Open this page in Chrome.",
      "Tap the three dots ⋮ at the top right of Chrome.",
      "Tap “Install app” (on some phones it says “Add to Home screen”).",
      "Tap “Install”. Mosphat opens on its own, like a normal app.",
    ];
  }
  return [
    "Look at the address bar for a small install icon — a screen with a downward arrow — and click it.",
    "If you don’t see it, open the ⋮ menu in Chrome or Edge.",
    "Choose “Install Mosphat” (Edge says “Apps ▸ Install this site as an app”).",
    "Click “Install”. Mosphat then opens in its own clean window.",
  ];
}

export function isNoteDismissed() {
  try {
    const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return until > Date.now();
  } catch {
    return false;
  }
}

export function dismissNote() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 864e5));
  } catch {}
}

/* A calm, optional card. Nothing pops up, nothing covers content.
   Sits below the profile card: intro on the left, steps on the right. */
const PHONE_ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <rect x="12" y="4" width="24" height="40" rx="5" fill="none" stroke="currentColor" stroke-width="2.4"/>
  <path d="M21 8.5h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M24 25v9m0 0 4.5-4.5M24 34l-4.5-4.5" stroke="currentColor" stroke-width="2.4"
        stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export function installAppCardHTML() {
  const current = platform();
  const steps = installSteps(current);
  const inApp = isInAppBrowser();
  return `<section class="install-note" id="install-note" aria-labelledby="install-note-title">
    <div class="install-note-intro">
      <span class="install-note-icon">${PHONE_ICON}</span>
      <div>
        <p class="install-note-eyebrow">Get the app</p>
        <h3 id="install-note-title">Keep Mosphat one tap away</h3>
        <p class="install-note-lead">Add Mosphat to your home screen and it opens like a normal app — full screen, no browser bars, and your account stays signed in. Nothing to download, nothing to pay.</p>
        <p class="install-note-meta">Optional · about 10 seconds · you can remove it any time</p>
      </div>
    </div>
    <div class="install-note-how">
      <div class="install-note-how-head">
        <p class="install-note-label">How to add it on your device</p>
        <button type="button" class="install-note-hide" data-install-hide aria-label="Hide this tip">Hide tip</button>
      </div>
      ${inApp ? `<p class="install-note-tip">You opened this page inside another app (like WhatsApp or Facebook). Tap ⋮ or Share and choose “Open in browser” first, then follow these steps.</p>` : ""}
      <div class="install-note-tabs" role="tablist" aria-label="Choose your device">
        ${["ios", "android", "desktop"].map((k) => `<button type="button" role="tab" class="install-tab${k === current ? " is-active" : ""}" data-install-tab="${k}" aria-selected="${k === current}">${platformLabel(k)}</button>`).join("")}
      </div>
      <ol class="install-note-steps" data-install-steps>
        ${steps.map((s) => `<li><span>${s}</span></li>`).join("")}
      </ol>
      <div class="install-note-actions">
        ${supportsDirectInstall()
          ? `<button type="button" class="btn btn-primary btn-sm" data-install-now>Add to home screen</button>`
          : ""}
        <span class="install-note-hint" data-install-hint${supportsDirectInstall() ? " hidden" : ""}>Follow the steps above — there is no file to download.</span>
      </div>
    </div>
  </section>`;
}

export function initInstallAppCard(root = document) {
  const card = root.querySelector?.("#install-note") || document.getElementById("install-note");
  if (!card || isStandalone() || isNoteDismissed()) {
    card?.remove();
    return;
  }

  let chosen = platform();
  const stepsEl = card.querySelector("[data-install-steps]");
  card.querySelectorAll("[data-install-tab]").forEach((btn) => {
    btn.onclick = () => {
      chosen = btn.dataset.installTab;
      card.querySelectorAll("[data-install-tab]").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      if (stepsEl) stepsEl.innerHTML = installSteps(chosen).map((s) => `<li><span>${s}</span></li>`).join("");
    };
  });

  card.querySelector("[data-install-hide]")?.addEventListener("click", () => {
    dismissNote();
    card.remove();
  });

  /* The button exists only where the browser can install directly, and it
     opens the browser's own dialog. If the dialog cannot open, the visitor is
     pointed at the steps instead of being left with a dead control. */
  const installBtn = card.querySelector("[data-install-now]");
  const hint = card.querySelector("[data-install-hint]");
  if (installBtn) {
    installBtn.onclick = async () => {
      const outcome = await promptInstall();
      if (outcome === "accepted") { card.remove(); return; }
      if (outcome === "unavailable" && hint) {
        hint.textContent = "This browser is not offering the install dialog right now — follow the steps above.";
        hint.hidden = false;
      }
    };
  }

  document.addEventListener("pwa:installed", () => card.remove(), { once: true });
}
