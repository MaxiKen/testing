/* Load the web fonts without blocking the first paint.

   The Google Fonts stylesheet used to be a normal <link rel="stylesheet"> in the
   head, which means: nothing on the page renders until Google answers. On a slow
   or blocked connection that is the single longest wait on the site, and it is
   waiting for a font.

   Now the stylesheet is fetched with media="print" (browsers treat it as
   non-render-blocking) and switched to "all" the moment it arrives. The text
   paints immediately in the fallback stack and swaps when the real face lands;
   the CSS keeps `display=swap` and matching fallback metrics so the swap does
   not move anything.

   This file is a classic script loaded in the head on purpose — it must run
   before the body paints, and it is a few hundred bytes. It is CSP-safe: no
   inline handler, nothing but a media switch. */
(function () {
  var links = document.querySelectorAll('link[data-web-fonts]');
  for (var i = 0; i < links.length; i++) {
    var link = links[i];
    var done = function (el) {
      return function () { el.media = "all"; el.removeAttribute("data-web-fonts"); };
    };
    if (link.sheet) { done(link)(); }
    else {
      link.addEventListener("load", done(link));
      link.addEventListener("error", done(link));
    }
    /* A browser that cached the stylesheet fires no load event for it. */
    setTimeout(done(link), 3000);
  }
})();
