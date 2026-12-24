/* Loads an editable file from /data. "no-cache" makes admin edits show on the next visit. */
export async function loadJSON(name) {
  const res = await fetch(new URL(`../../../data/${name}.json`, import.meta.url), { cache: "no-cache" });
  if (!res.ok) throw new Error(`Could not load data/${name}.json (${res.status})`);
  return res.json();
}
