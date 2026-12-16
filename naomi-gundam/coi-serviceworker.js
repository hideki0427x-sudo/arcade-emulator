// Cross-origin isolation shim for hosts that cannot set COOP/COEP headers
// (e.g. GitHub Pages). Adds the headers to same-origin responses so
// SharedArrayBuffer is available to the Flycast WASM core.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  // Never intercept blob:/data: URLs (user ROM/CHD files are passed as blob
  // URLs; fetching them from the SW fails and EmulatorJS shows Network Error).
  if (!event.request.url.startsWith("http")) return;
  if (event.request.cache === "only-if-cached" && event.request.mode !== "same-origin") return;
  event.respondWith(
    fetch(event.request).then((response) => {
      if (response.status === 0) return response;
      const headers = new Headers(response.headers);
      headers.set("Cross-Origin-Opener-Policy", "same-origin");
      headers.set("Cross-Origin-Embedder-Policy", "require-corp");
      headers.set("Cross-Origin-Resource-Policy", "cross-origin");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }).catch(() => fetch(event.request))
  );
});
