/* Renders a video tour from whatever the admin uploaded:
   an uploaded MP4 (object storage) or a YouTube / Vimeo link. */
import { escapeHtml } from "../utils/helpers.js";

const YOUTUBE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i;
const VIMEO = /vimeo\.com\/(?:video\/)?(\d{5,})/i;

export function videoKind(src) {
  const url = String(src || "");
  if (YOUTUBE.test(url)) return "youtube";
  if (VIMEO.test(url)) return "vimeo";
  return "file";
}

export function videoFrameHTML({ src, title = "Video tour", poster = "" } = {}) {
  const url = String(src || "").trim();
  if (!url) return "";
  const safeTitle = escapeHtml(title);

  const yt = url.match(YOUTUBE);
  if (yt) {
    return `<div class="video-frame">
      <iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="${safeTitle}"
        loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
        referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
    </div>`;
  }

  const vimeo = url.match(VIMEO);
  if (vimeo) {
    return `<div class="video-frame">
      <iframe src="https://player.vimeo.com/video/${vimeo[1]}" title="${safeTitle}"
        loading="lazy" allow="autoplay; fullscreen; picture-in-picture"
        referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
    </div>`;
  }

  return `<div class="video-frame">
    <video controls preload="none" playsinline ${poster ? `poster="${escapeHtml(poster)}"` : ""}>
      <source src="${escapeHtml(url)}" type="video/mp4">
      Your browser cannot play this video.
    </video>
  </div>`;
}
