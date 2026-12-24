// Service worker : l'espace pro s'ouvre même avec un réseau faible.
// Fichiers de l'appli : réseau d'abord (toujours la dernière version), sinon la copie gardée sur le téléphone.
// Les appels à Supabase (les données des clientes) ne sont JAMAIS gardés.
const CACHE = "tah-v6";
const FICHIERS = ["./", "index.html", "pro.html", "style.css", "config.js", "commun.js", "demo.js", "reservation.js", "pro.js", "vendor/qrcode.js", "manifest.webmanifest", "icon-192.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then(r => { if (r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(c => c || Response.error()))
  );
});
