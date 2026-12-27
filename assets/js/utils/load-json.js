/* Loads an editable file from /data. "no-cache" makes admin edits show on the
   next visit.

   The path is root-relative on purpose. It used to be `new URL("../../../data/…",
   import.meta.url)`, which quietly depended on how deep the module happened to
   sit — true for assets/js/config.js, false the moment the code is bundled into
   assets/js/dist/app.js (that version asked for /assets/data/site.json and got a
   404, so every page fell back to built-in defaults). Root-relative works from
   any location. */
export async function loadJSON(name) {
  const res = await fetch(`/data/${name}.json`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Could not load data/${name}.json (${res.status})`);
  return res.json();
}
