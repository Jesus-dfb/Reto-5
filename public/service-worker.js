const CACHE = 'parkfinder-static-v1';
const ASSETS = [
  '/',
  '/stylesheets/style.css',
  '/javascripts/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('fetch', (event) => {
  event.respondWith(caches.match(event.request).then((res) => res || fetch(event.request)));
});
