/* One place where a network call is bounded.

   Before this existed every fetch() in the app could wait forever: a slow or
   hanging API froze whatever was waiting on it (the header, the footer, a
   listing page) with no message and no way out. Everything now goes through
   fetchJSON(), which always finishes:

   - every request has a deadline (AbortController + timer);
   - a GET may be retried once, because repeating it is safe;
   - a POST/PATCH/DELETE is never retried, so a payment is not started twice;
   - failures arrive as a NetworkError that says what went wrong in words a
     guest can act on, and page code can paint an error state with a retry. */

export class NetworkError extends Error {
  constructor(message, { status = 0, timeout = false, offline = false } = {}) {
    super(message);
    this.name = "NetworkError";
    this.status = status;
    this.timeout = timeout;
    this.offline = offline;
  }
}

/* Long enough for a cold database, short enough that nobody stares at a
   skeleton for half a minute. A read that misses this deadline is retried once
   and then reported; a write gets longer, because a booking or a payment is
   worth waiting for. */
export const DEFAULT_TIMEOUT = 8000;
export const WRITE_TIMEOUT = 20000;

const isOffline = () => (typeof navigator !== "undefined" && navigator.onLine === false);

/* A short, human sentence for any error this module can throw. */
export function friendlyMessage(err, fallback = "Something went wrong. Please try again.") {
  if (!err) return fallback;
  if (err instanceof NetworkError) {
    if (err.offline) return "You are offline. Check your connection and try again.";
    if (err.timeout) return "The server took too long to answer. Please try again.";
    if (err.status === 401) return "Please sign in to continue.";
    if (err.status === 403) return "You do not have access to that.";
    if (err.status === 404) return "We could not find that.";
    if (err.status === 429) return "Too many requests — please wait a moment and try again.";
    if (err.status >= 500) return "The server had a problem. Please try again in a moment.";
    return err.message || fallback;
  }
  return err.message || fallback;
}

/* The caller's own abort (a page being torn down) must stay silent: it is not a
   failure, and page code should not paint an error for it. */
export const isAbort = err => err?.name === "AbortError";

async function once(url, { timeout, headers, signal, ...init }) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(1, timeout));

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", forwardAbort, { once: true });
  }

  try {
    const res = await fetch(url, {
      credentials: "same-origin",
      cache: init.method && init.method !== "GET" ? "no-store" : "no-cache",
      ...init,
      headers,
      signal: controller.signal,
    });

    const text = await res.text();
    let data = {};
    if (text) {
      try { data = JSON.parse(text); }
      catch { data = { message: text.slice(0, 300) }; }
    }

    if (!res.ok) {
      throw new NetworkError(data.message || data.error || `Request failed (${res.status})`, { status: res.status });
    }
    return data;
  } catch (err) {
    if (timedOut) throw new NetworkError("The server took too long to answer.", { timeout: true });
    if (err instanceof NetworkError) throw err;
    if (err?.name === "AbortError") throw err;
    throw new NetworkError("The network request failed.", { offline: isOffline() });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", forwardAbort);
  }
}

export async function fetchJSON(url, {
  timeout = DEFAULT_TIMEOUT,
  retry = 1,
  retryDelay = 400,
  headers,
  signal,
  ...init
} = {}) {
  const method = String(init.method || "GET").toUpperCase();
  const attempts = method === "GET" ? Math.max(1, Number(retry) + 1) : 1;
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await once(url, { timeout, headers, signal, ...init });
    } catch (err) {
      lastError = err;
      if (isAbort(err) || signal?.aborted) throw err;
      const retryable = err instanceof NetworkError && !err.offline
        && (err.timeout || err.status === 0 || err.status === 429 || err.status >= 500);
      if (!retryable || attempt === attempts) throw err;
      await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
    }
  }
  throw lastError;
}
