const REQUEST_INTERVAL_MS = 1100;
const DEFAULT_TIMEOUT_MS = 8000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let requestQueue = Promise.resolve();
let lastRequestAt = 0;

export function getExternalRequestUserAgent() {
  const contact = process.env.NOMINATIM_CONTACT?.trim() || "contact not provided";
  return `RutaPH/1.0 (${contact})`;
}

export function queuedExternalRequest(url, { headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const request = requestQueue.then(async () => {
    const delay = REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt);
    if (delay > 0) await wait(delay);
    lastRequestAt = Date.now();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        headers: {
          "User-Agent": getExternalRequestUserAgent(),
          ...headers,
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  requestQueue = request.then(() => undefined, () => undefined);
  return request;
}
