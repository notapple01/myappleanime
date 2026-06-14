// MyAppleAnime service worker — cache offline dello "shell" dell'app.
// Cambia il numero di versione quando aggiorni i file, così iOS scarica la nuova versione.
const CACHE = 'myappleanime-v7';

const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/api.js',
  './js/storage.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Le chiamate all'API anime e le immagini dei poster: prima la rete, poi la cache (dati freschi).
  if (url.hostname.includes('jikan.moe') || url.hostname.includes('myanimelist') || url.hostname.includes('cdn.myanimelist')) {
    e.respondWith(
      fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => caches.match(e.request))
    );
    return;
  }

  // File dell'app: prima la cache (apertura veloce e offline).
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});
