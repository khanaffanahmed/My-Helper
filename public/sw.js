// Keeps a copy of the app's own files, so it still opens (and explains itself) when offline.
// API responses are never cached. The Worker fills in the version and feature list on each deployment.
const CACHE = 'jarvis-__VERSION__';
const FEATURES = __FEATURES__;

const FILES = [
  '/',
  '/styles.css',
  '/app.js',
  '/api.js',
  '/ui.js',
  '/screens/account.js',
  '/screens/auth.js',
  '/screens/home.js',
  '/features/config.js',
  ...FEATURES.flatMap((id) => [`/features/${id}/screen.js`, `/features/${id}/card.js`]),
  '/HomeSweetHome.webp',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

// Network first, so a new deployment shows up straight away; the cache is only the offline fallback.
async function networkFirst(path, request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(path, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(path);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Everything else, including every /api/ call, goes straight to the network and is never stored.
  if (request.method !== 'GET' || url.origin !== location.origin || !FILES.includes(url.pathname)) return;
  event.respondWith(networkFirst(url.pathname, request));
});
