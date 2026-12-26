import { assetUrl, escapeHtml } from "../utils/helpers.js";
import { onPageTeardown } from "../utils/page-scope.js";
export function openLightbox(images, start = 0) {
  if (!images?.length) return;
  let i = start;
  const box = document.createElement("div");
  box.className = "lightbox"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Photo gallery");
  box.innerHTML = `<button class="lightbox-btn lightbox-close" aria-label="Close">✕</button>
    <button class="lightbox-btn lightbox-prev" aria-label="Previous photo">‹</button>
    <img alt="">
    <button class="lightbox-btn lightbox-next" aria-label="Next photo">›</button>
    <div class="lightbox-counter"></div>`;
  document.body.append(box);
  document.body.style.overflow = "hidden";
  const img = box.querySelector("img"), counter = box.querySelector(".lightbox-counter");
  const show = (direction = 0) => {
    img.classList.remove("lightbox-photo-enter");
    void img.offsetWidth;
    img.dataset.motionDirection = String(direction);
    img.src = assetUrl(images[i].src);
    img.alt = images[i].alt || "";
    counter.textContent = `${i + 1} / ${images.length}`;
    img.classList.add("lightbox-photo-enter");
  };
  const move = d => { i = (i + d + images.length) % images.length; show(d); };
  const close = () => { box.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); };
  document.addEventListener("keydown", onKey);
  /* If the guest navigates away with the lightbox open, close it: the overlay
     and its key handler must not survive into the next page. */
  onPageTeardown(close);
  box.querySelector(".lightbox-close").onclick = close;
  box.querySelector(".lightbox-next").onclick = () => move(1);
  box.querySelector(".lightbox-prev").onclick = () => move(-1);
  box.addEventListener("click", e => { if (e.target === box) close(); });
  let touchX = null;
  box.addEventListener("touchstart", e => touchX = e.touches[0].clientX, { passive: true });
  box.addEventListener("touchend", e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 45) move(dx < 0 ? 1 : -1);
    touchX = null;
  }, { passive: true });
  show();
}
export { escapeHtml };
