/* El Camino offline helper.
   Same-site files only: the newest copy from the internet when online,
   the saved copy when offline. Firebase, the tutor and the voices are
   never touched here (storage.js already keeps progress offline). */
const CACHE = "camino-app-v13b";
const SHELL = ["./", "index.html", "app.js", "app.css", "storage.js", "firebase-config.js", "icon-180.png", "manifest.webmanifest",
  "fonts/YoungSerif-Regular.woff", "fonts/WorkSans-Regular.woff", "fonts/WorkSans-Bold.woff", "fonts/DMMono-Regular.woff", "fonts/Outfit-Regular.woff", "fonts/Outfit-Bold.woff"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("camino-app-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const fontOrIcon = url.pathname.includes("/fonts/") || url.pathname.endsWith(".png");
  if (fontOrIcon) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  // Online: the newest copy. Weak signal: after 4 seconds use the saved copy. Offline: the saved copy.
  const net = fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  });
  const saved = () => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("index.html") : undefined));
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { saved().then((hit) => { if (hit && !done) { done = true; resolve(hit); } }); }, 4000);
    net.then((res) => { if (!done) { done = true; clearTimeout(timer); resolve(res); } })
      .catch(() => saved().then((hit) => { if (!done) { done = true; clearTimeout(timer); resolve(hit || Response.error()); } }));
  }));
});
