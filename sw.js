// Service Worker for Static Shell & Hashed Vite Assets (Zero-Lag Caching on GitHub Pages)
// Strictly caches static frontend shell/assets/images ONLY; NEVER caches /api/ or external servers.

const CACHE_NAME = 'moi-ubari-static-v2';

function getScopeIndexRequest() {
  return new Request(new URL('./index.html', self.registration.scope).href);
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      const urls = ['./', './index.html', './moi-logo.png', './director-ubari.jpg'];
      return Promise.allSettled(
        urls.map((u) => cache.add(new Request(new URL(u, self.registration.scope).href, { cache: 'reload' })))
      );
    }).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // Never intercept cross-origin requests (Cloudflare tunnel API, Google Fonts, etc.), /api/ paths, or server-config.json
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/') || url.pathname.includes('server-config.json')) return;

  // 1. Navigation / HTML shell: serve cached index.html immediately (<5ms), refresh in background
  const isNav =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html');

  if (isNav) {
    const indexKey = getScopeIndexRequest();
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), 1800) : null;
          const netRes = await fetch(indexKey, { cache: 'no-cache', ...(ctrl ? { signal: ctrl.signal } : {}) });
          if (timer) clearTimeout(timer);
          if (netRes && netRes.ok) {
            cache.put(indexKey, netRes.clone()).catch(() => {});
            return netRes;
          }
        } catch (_) {}
        const cached = await cache.match(indexKey);
        return cached || fetch(req);
      })
    );
    return;
  }

  // 2. Content-hashed Vite JS/CSS chunks: Cache-First (immutable filenames)
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res && res.ok) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      })
    );
    return;
  }

  // 3. Static images, icons, manifests: Stale-While-Revalidate
  if (/\.(?:png|jpe?g|svg|webp|ico|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }
        const net = await networkFetch;
        return net || fetch(req);
      })
    );
  }
});
