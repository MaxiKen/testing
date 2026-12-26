/* Video that works with whatever the owner pastes in Admin.
   YouTube and Vimeo links cannot play inside a <video> tag, so they are turned
   into embeds; anything else (an uploaded .mp4) stays a normal player. */
import { escapeHtml, assetUrl } from "../utils/helpers.js";

const YOUTUBE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/i;
const VIMEO = /vimeo\.com\/(?:video\/)?(\d+)/i;

/* Returns { kind, id } where kind is "youtube", "vimeo" or "file". */
export function videoKind(src) {
  const url = String(src || "").trim();
  if (!url) return { kind: "none", id: "" };
  const yt = url.match(YOUTUBE);
  if (yt) return { kind: "youtube", id: yt[1] };
  const vm = url.match(VIMEO);
  if (vm) return { kind: "vimeo", id: vm[1] };
  return { kind: "file", id: url };
}

export function isEmbedded(src) {
  const { kind } = videoKind(src);
  return kind === "youtube" || kind === "vimeo";
}

/* Markup for one video. `title` is used for the player label and alt text. */
export function videoHTML({ src, title = "Video tour", poster = "", id = "" } = {}) {
  const { kind, id: key } = videoKind(src);
  const label = escapeHtml(title);
  if (kind === "youtube") {
    return `<div class="video-frame"><iframe
      src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?rel=0"
      title="${label}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
  }
  if (kind === "vimeo") {
    return `<div class="video-frame"><iframe
      src="https://player.vimeo.com/video/${encodeURIComponent(key)}"
      title="${label}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
  }
  if (kind === "none") return "";
  return `<div class="video-frame"><video${id ? ` id="${escapeHtml(id)}"` : ""} controls preload="none"${poster ? ` poster="${escapeHtml(assetUrl(poster))}"` : ""}>
    <source src="${escapeHtml(assetUrl(key))}" type="video/mp4">
    Your browser does not support video playback.
  </video></div>`;
}
