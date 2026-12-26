// Bump VERSION when the file list changes.
const VERSION = 'sable-v5';
const FILES = ["./", "index.html", "styles.css", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "src/main.js", "src/pwa.js", "src/share.js", "src/storage.js", "src/ui/ui.js", "src/game/sim.js", "src/game/render.js", "src/audio/audio.js"];
const wanted = url => url.startsWith(self.registration.scope) || url.startsWith('https://cdn.jsdelivr.net/');

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
// No skipWaiting: an update takes over only after every Sable tab is closed, never mid-run.
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('sable-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  const urls = (event.data?.cache ?? []).filter(wanted);
  event.waitUntil(caches.open(VERSION).then(cache => Promise.allSettled(urls.map(async url => (await cache.match(url)) || cache.add(url)))));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !wanted(request.url)) return;
  event.respondWith(caches.open(VERSION).then(async cache => {
    const navigate = request.mode === 'navigate';
    const cached = () => cache.match(request, { ignoreSearch: navigate });
    // Pinned CDN files never change: cache first. Game files: network first, so updates show at once.
    if (!request.url.startsWith(self.registration.scope)) {
      const hit = await cached();
      if (hit) return hit;
    }
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch (error) {
      const hit = (await cached()) || (navigate && await cache.match('index.html'));
      if (hit) return hit;
      throw error;
    }
  }));
});
