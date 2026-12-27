/* A tiny browser for the tests.

   The front end is plain ES modules that talk to the DOM and to fetch(), so a
   jsdom window plus a fake fetch is all that is needed to exercise it without a
   server, a database or a browser. Nothing here is imported by the site. */
import { JSDOM } from "jsdom";

export function setupDom(html = "<!doctype html><html><body></body></html>", url = "https://mosphatluxuryapartment.com/") {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });

  const globals = {
    window: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
    sessionStorage: dom.window.sessionStorage,
    location: dom.window.location,
    history: dom.window.history,
    HTMLElement: dom.window.HTMLElement,
    Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent,
    Node: dom.window.Node,
  };

  const saved = new Map();
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }

  return {
    dom,
    window: dom.window,
    document: dom.window.document,
    cleanup() {
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
      dom.window.close();
    },
  };
}

/* A fetch() stand-in: `handler(url, options)` returns { status, body } and every
   call is recorded, so a test can assert how many requests were made. */
export function mockFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;

  globalThis.fetch = async (input, options = {}) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push({ url, options });
    const result = await handler(url, options);
    const body = result?.body;
    const text = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body);
    return {
      ok: (result?.status ?? 200) >= 200 && (result?.status ?? 200) < 300,
      status: result?.status ?? 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => text,
      json: async () => JSON.parse(text || "null"),
    };
  };

  return {
    calls,
    restore() { globalThis.fetch = original; },
  };
}

/* A Netlify-function-shaped request for the server-side helpers. */
export function fakeRequest(url, { method = "GET", headers = {}, body } = {}) {
  return new Request(url, {
    method,
    headers,
    ...(body ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });
}
