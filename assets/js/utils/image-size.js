/* Requests a smaller copy from Unsplash. Other image paths are returned unchanged. */
export const sized = (src, width) => src.includes("images.unsplash.com") ? src.replace(/([?&]w=)\d+/, "$1" + width) : src;
