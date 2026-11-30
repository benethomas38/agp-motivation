// Service worker : installation, appli consultable hors connexion, notifications push.
// Réseau d'abord (toujours la dernière version en ligne), cache en secours. Photos : cache d'abord.
const SHELL = "spot-shell", DATA = "spot-data", FILES = "spot-files";
const ASSETS = [
  "/", "/index.html", "/manifest.webmanifest", "/css/app.css", "/shared/rules.js", "/icons/icon-192.png",
  "/js/app.js", "/js/pb.js", "/js/ui.js", "/js/store.js", "/js/push.js",
  ...["auth", "group", "feed", "log", "session", "profile", "admin", "install", "celebrate", "chat", "challenges", "stats", "notifs"].map((v) => `/js/views/${v}.js`)
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    if (req.mode === "navigate") return (await caches.match("/index.html")) || Response.error();
    throw err;
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(FILES);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/realtime") || url.pathname.startsWith("/_/")) return;
  if (url.pathname.startsWith("/api/files/")) return e.respondWith(cacheFirst(e.request));
  e.respondWith(networkFirst(e.request, url.pathname.startsWith("/api/") ? DATA : SHELL));
});

// Notifications : affichage, puis ouverture de l'écran concerné au toucher
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "AGP Motivation", {
    body: d.body || "", tag: d.tag, renotify: !!d.tag, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: d.url || "#/" }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL("/" + (e.notification.data?.url || "#/"), self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    const w = wins.find((c) => c.url.startsWith(self.location.origin));
    return w ? w.focus().then(() => w.navigate(url)) : self.clients.openWindow(url);
  }));
});
