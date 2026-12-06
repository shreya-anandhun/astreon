// Service worker: makes the page work with no signal.
//   - App shell (HTML, CSS, JS, fonts, coastline): cache first, refreshed in
//     the background when online (stale-while-revalidate).
//   - Orbit data under data/: network first, falling back to the cached copy,
//     so predictions keep working offline from the last elements we saw.
// Bump VERSION when files change so old caches are dropped.
const VERSION = 'astreon-v2';
const SHELL = [
  './', 'index.html', 'styles.css', 'effects.css', 'manifest.webmanifest', 'icon.svg',
  'src/app.js', 'src/data.js', 'src/location.js', 'src/alerts.js',
  'src/ui/map.js', 'src/ui/skychart.js', 'src/ui/landing.js', 'src/ui/explain.js', 'src/ui/regions.js', 'src/ui/globe.js', 'src/ui/sparkles.js', 'src/ui/motion.js',
  'src/astro/time.js', 'src/astro/frames.js', 'src/astro/sun.js', 'src/astro/eclipse.js', 'src/astro/propagate.js',
  'src/astro/magnitude.js', 'src/astro/passes.js', 'src/astro/groundtrack.js', 'src/astro/tonight.js',
  'vendor/satellite.js', 'vendor/astronomy-engine.js', 'vendor/three.js',
  'vendor/textures/earth_atmos_2048.jpg', 'vendor/textures/earth_lights_2048.png', 'vendor/textures/earth_clouds_1024.png', 'vendor/textures/earth_specular_2048.jpg', 'vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'vendor/lenis.min.js',
  'vendor/fonts/Geist-Variable.woff2', 'vendor/fonts/GeistMono-Variable.woff2',
  'data/coastline.json', 'data/satellites.json', 'data/stations.json', 'data/visual.json', 'data/meta.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) return; // CelesTrak etc.: let the page handle failures itself
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(e.request).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => {
    const net = fetch(e.request).then((res) => { if (res.ok) caches.open(VERSION).then((c) => c.put(e.request, res.clone())); return res; }).catch(() => hit);
    return hit || net;
  }));
});
