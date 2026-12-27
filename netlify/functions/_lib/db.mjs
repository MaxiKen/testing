/* The database habits every function shares.

   Three problems kept showing up in production, and all three made the site
   feel broken rather than merely slow:

   1. **DDL on every request.** Readers used to run `CREATE TABLE IF NOT
      EXISTS` before every SELECT. That is a second round trip, it takes a lock,
      and when several page requests arrive together (apartments + settings + me)
      they queue behind each other. Two requests becoming one, and a schema check
      running once per instance instead of once per request, is the difference
      between a page that paints and a page that spins.
   2. **A missing table became a 500/502.** If the setup never ran, the read
      threw and the function returned a gateway error. Now the read retries
      itself after creating the table.
   3. **One dropped connection became a failure.** Serverless instances open a
      fresh HTTPS connection to Postgres; a blip is worth one quick retry for a
      read (never for a write — see query()'s `retries` argument).

   Nothing here changes what is stored or who may read it: it only decides how
   many round trips a request costs and how a transient error is handled. */

import { neon } from "@neondatabase/serverless";

/* One client per connection string, per instance. neon() is cheap, but the
   client owns the fetch keep-alive, so reusing it avoids a new TLS handshake per
   query. */
const clients = new Map();

export function getSql(url) {
  let sql = clients.get(url);
  if (!sql) {
    sql = neon(url);
    clients.set(url, sql);
  }
  return sql;
}

/* Schema setup, once per table per instance.

   Concurrent callers share the same promise, so three requests in a cold start
   run the CREATE TABLE once and wait for it together. A failed setup is
   forgotten, so the next request tries again instead of failing forever. */
const ensured = new Map();

export function ensureOnce(key, fn) {
  let pending = ensured.get(key);
  if (!pending) {
    pending = Promise.resolve().then(fn);
    /* Keep the rejection handled on the map entry (callers still see it) and
       drop the entry so a later request can retry the setup. */
    pending.catch(() => ensured.delete(key));
    ensured.set(key, pending);
  }
  return pending;
}

/* Tests only: forget what has been set up. */
export function resetSchemaCache() {
  ensured.clear();
}

/* Postgres' "relation does not exist". Checked by code first (the driver keeps
   it on the error), then by message for older drivers. */
export function isMissingTable(err) {
  const code = err?.code || err?.cause?.code || "";
  if (code === "42P01") return true;
  const message = String(err?.message || err?.cause?.message || "");
  return /relation "[^"]+" does not exist/i.test(message);
}

/* A connection-level failure: worth one retry. A constraint violation or a
   syntax error is not. */
export function isTransient(err) {
  const code = String(err?.code || err?.cause?.code || "");
  if (["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"].includes(code)) return true;
  const message = String(err?.message || err?.cause?.message || "");
  return /fetch failed|network|socket hang up|connection (reset|closed|terminated)|timed? ?out/i.test(message);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* Run a parameterised statement ($1, $2 …).

   `retries` defaults to 1 and should stay 0 for anything that writes: a retried
   INSERT could be applied twice. Reads are safe to repeat. */
export async function query(sql, text, params = [], { retries = 1, retryDelayMs = 120 } = {}) {
  let attempt = 0;
  for (;;) {
    try {
      return await sql.query(text, params);
    } catch (err) {
      if (attempt >= retries || !isTransient(err)) throw err;
      attempt += 1;
      await wait(retryDelayMs);
    }
  }
}

/* A read that must not fail merely because the table has never been created:
   create it (once) and try the read again. */
export async function queryWithSchema(sql, text, params, ensure) {
  try {
    return await query(sql, text, params);
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    await ensure();
    return query(sql, text, params);
  }
}

/* Runs `fn` with a deadline, so a hung dependency can never hold a function
   open until the platform kills it with a bare 502. */
export async function withTimeout(promise, ms, label = "operation") {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
