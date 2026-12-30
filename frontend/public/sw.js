/* RISE OS Service Worker — offline app shell & isolated, account-safe API caching */
const SHELL_CACHE = "rise-os-shell-v37";
const API_CACHE = "rise-os-api-v1";
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/theme-init.js",
  "/manifest.webmanifest",
  "/brand/rise-os-mark.svg",
  "/brand/rise-os-logo.png",
  "/brand/rise-os-emblem.png",
  "/icons/favicon.svg",
  "/icons/favicon-32.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-96.png",
  "/icons/icon-144.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
];

// Never cache auth, exports, AI endpoints, or health probes on device storage
const NO_CACHE_API_PREFIXES = [
  "/api/auth/",
  "/api/profile/export",
  "/api/intelligence/",
  "/api/health",
];

function shouldCacheApiPath(pathname) {
  return !NO_CACHE_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== API_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Clear per-user cached API responses on sign-in, sign-up, logout, or 401
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_API_CACHE") {
    event.waitUntil(caches.delete(API_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never intercept non-GET requests (mutations must hit the server honestly)
  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  // API GETs: network-first; only cache non-sensitive GETs into dedicated API_CACHE
  if (url.pathname.startsWith("/api/")) {
    if (!shouldCacheApiPath(url.pathname)) {
      event.respondWith(fetch(request));
      return;
    }
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
            const clone = res.clone();
            caches.open(API_CACHE).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.open(API_CACHE).then((cache) => cache.match(request)))
    );
    return;
  }

  // Navigation requests: network-first with cached app shell fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Static assets: cache-first with background refresh
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
