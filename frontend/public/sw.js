/* PrepMate AI service worker (V14)
   - Never touches API calls, POST requests or anything cross-origin except Google Fonts.
   - /assets/* files have a content hash in their name, so they are cached "forever" (cache-first).
   - The page itself (index.html) is network-first with a short timeout, so a new deploy is picked up
     immediately online, while slow / flaky mobile networks fall back to the last good copy instantly. */
const VERSION = "pm-v14";
const ASSETS = `${VERSION}-assets`;
const PAGES = `${VERSION}-pages`;
const FONTS = `${VERSION}-fonts`;
const MAX_ASSETS = 80;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([ASSETS, PAGES, FONTS]);
    for (const key of await caches.keys()) if (key.startsWith("pm-") && !keep.has(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) { cache.put(request, res.clone()); trim(cacheName, MAX_ASSETS); }
  return res;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const net = fetch(request).then((res) => { if (res.ok || res.type === "opaque") cache.put(request, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGES);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), 4000)),
    ]);
    if (res.ok) cache.put("./index-shell", res.clone());
    return res;
  } catch {
    const cached = await cache.match("./index-shell");
    if (cached) return cached;
    return fetch(request);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/") || url.pathname === "/health" || url.pathname === "/ready") return;
    if (request.mode === "navigate") { event.respondWith(networkFirstPage(request)); return; }
    if (/\/assets\/.+\.(js|css|woff2?|png|jpg|jpeg|svg|webp)$/.test(url.pathname)) { event.respondWith(cacheFirst(request, ASSETS)); return; }
    return;
  }

  if (url.hostname === "fonts.gstatic.com") { event.respondWith(cacheFirst(request, FONTS)); return; }
  if (url.hostname === "fonts.googleapis.com") { event.respondWith(staleWhileRevalidate(request, FONTS)); return; }
});
