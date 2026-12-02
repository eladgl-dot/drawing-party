// Service worker: makes the app installable and lets it start without internet.
// Network first: when online every file is fetched fresh (never an old cached copy);
// the cache is only a fallback for offline. The deploy stamps VERSION, so each new deploy
// is a new worker that clears the old cache.
const VERSION = "dev";   // @stamp
const CACHE = "dp-" + VERSION;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Only our own files. Firebase, fonts and Cast go straight to the network.
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.endsWith("version.json")) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: "no-cache" });     // ask the server every time (fresh after a deploy)
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
