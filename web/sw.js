/* Service worker: la app abre sin conexión; los precios se piden siempre a la red primero. */
const VERSION = "cesta-clara-v1";
const SHELL = ["./", "index.html", "styles.css", "logic.js", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const esDatos = url.pathname.includes("/data/");
  const esPropio = url.origin === location.origin;
  const esFuente = url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com");
  if (!esPropio && !esFuente) return;
  if (esDatos || (esPropio && e.request.mode === "navigate")) {
    // red primero (precios frescos), caché si no hay conexión
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((ca) => ca.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
    return;
  }
  // resto: caché primero y se refresca en segundo plano
  e.respondWith(caches.match(e.request).then((hit) => {
    const red = fetch(e.request).then((r) => { if (r.ok || r.type === "opaque") { const c = r.clone(); caches.open(VERSION).then((ca) => ca.put(e.request, c)); } return r; }).catch(() => hit);
    return hit || red;
  }));
});
