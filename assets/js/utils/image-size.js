/* Image helpers.

   `sized()` asks Unsplash for a smaller copy of a stock photo. Photos the owner
   uploads are served by /api/media, which does not resize, so those come back
   unchanged.

   `responsive()` adds a srcset when — and only when — the URL actually supports
   a width parameter. That is the honest version of responsive images: the browser
   picks a 640px copy for a phone card and a 1280px copy for a retina desktop,
   instead of downloading one guess at every size. For anything else it returns
   just the src, so a CDN that ignores `w=` is never asked for a file that does
   not exist. */
export const sized = (src, width) =>
  src.includes("images.unsplash.com") ? src.replace(/([?&]w=)\d+/, "$1" + width) : src;

export const canResize = src => typeof src === "string" && src.includes("images.unsplash.com");

/* Returns a string of extra <img> attributes (srcset + sizes), or "" when the
   source cannot be resized. */
export function responsive(src, { widths = [640, 960, 1280], sizes = "100vw" } = {}) {
  if (!canResize(src)) return "";
  const list = widths.map(w => `${sized(src, w)} ${w}w`).join(", ");
  return ` srcset="${list}" sizes="${sizes}"`;
}
