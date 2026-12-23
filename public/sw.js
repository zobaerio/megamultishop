/* Mega Multi Shop service worker — Step 15 (PWA offline + push).
 *
 * Caching strategy (hand-written; the project has no SW plugin):
 *   - App shell + public static files: precached at install.
 *   - Hashed build assets (/assets/*): cache-first — the filename hash
 *     IS the version, so a cached entry can never go stale.
 *   - Page navigations: network-first, falling back to the cached page
 *     and finally to /offline.html.
 *   - Product images (any origin): runtime cache-first with a hard cap
 *     (oldest entries evicted), so repeat browsing works offline
 *     without unbounded storage growth.
 *   - Supabase (*.supabase.co: REST / Auth / Functions / Storage) and
 *     every non-GET request: NEVER intercepted for caching — orders,
 *     account and catalogue data must always be live.
 *   - Push: `push` events show the notification; `notificationclick`
 *     focuses/opens the payload URL.
 *
 * Bump SW_VERSION when this file changes so old caches are dropped.
 */
const SW_VERSION = "mms-sw-v100";
const STATIC_CACHE = `${SW_VERSION}-static`;
const PAGE_CACHE = `${SW_VERSION}-pages`;
const IMAGE_CACHE = `${SW_VERSION}-images`;
const IMAGE_CACHE_LIMIT = 240;

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/offline.html",
  "/manifest.webmanifest",
  "/app-icon-192.png",
  "/app-icon-512.png",
  "/favicon.ico",
  "/favicon-48.png",
  "/favicon-96.png",
  "/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !key.startsWith(SW_VERSION))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

async function trimImageCache() {
  const cache = await caches.open(IMAGE_CACHE);
  const keys = await cache.keys();
  if (keys.length <= IMAGE_CACHE_LIMIT) return;
  await Promise.all(
    keys.slice(0, keys.length - IMAGE_CACHE_LIMIT).map((key) => cache.delete(key))
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Update-check marker: always live, never cached.
  if (url.pathname === "/version.json") return;

  // Supabase API/auth/functions/storage: always live, never cached.
  if (
    url.hostname.endsWith(".supabase.co") ||
    url.pathname.startsWith("/rest/v1/") ||
    url.pathname.startsWith("/auth/v1/") ||
    url.pathname.startsWith("/functions/v1/") ||
    url.pathname.startsWith("/storage/v1/")
  ) {
    return;
  }

  // Web fonts: cache-first (Google Fonts files are immutable).
  if (request.destination === "font" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && (response.ok || response.type === "opaque")) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })()
    );
    return;
  }

  // Product images: cache-on-view, capped.
  if (request.destination === "image") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(IMAGE_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === "opaque")) {
            cache.put(request, response.clone()).then(trimImageCache).catch(() => {});
          }
          return response;
        } catch {
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  // Page navigations: network-first, page cache, then offline page.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGE_CACHE);
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            cache.put("/index.html", response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cachedPage =
            (await cache.match("/index.html")) ||
            (await caches.match("/index.html")) ||
            (await caches.match("/offline.html"));
          return cachedPage || Response.error();
        }
      })()
    );
    return;
  }

  // Same-origin static + hashed assets: cache-first.
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(STATIC_CACHE);
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })()
    );
  }
});

/* ── Web Push ─────────────────────────────────────────────────────── */

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "Mega Multi Shop";
  const options = {
    body: payload.body || "",
    icon: "/app-icon-192.png",
    badge: "/app-icon-192.png",
    data: { url: payload.url || "/" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of clientList) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch {
              /* navigation is best-effort */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })()
  );
});
