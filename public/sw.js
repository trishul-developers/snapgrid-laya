// Laya Snapgrid Service Worker (Offline Support v__APP_VERSION__)
const CACHE_NAME = 'laya-snapgrid-v__APP_VERSION__';

const getRelativeUrl = (path) => new URL(path, self.location.href).href;

const OPTIONAL_ASSETS = [
  './manifest.json',
  './icon.svg',
  './icon-maskable.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const indexUrl = getRelativeUrl('./index.html');
      const rootUrl = getRelativeUrl('./');

      const indexResponse = await fetch(indexUrl, { cache: 'no-cache' });
      if (!indexResponse || !indexResponse.ok) {
        throw new Error(`[SW] Failed to fetch core app shell: ${indexUrl}`);
      }

      const html = await indexResponse.clone().text();
      await cache.put(indexUrl, indexResponse.clone());
      await cache.put(rootUrl, indexResponse);

      const coreAssets = Array.from(
        new Set(
          Array.from(
            html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g),
            (match) => {
              try {
                return new URL(match[1], self.location.href).href;
              } catch (_err) {
                return null;
              }
            }
          ).filter((url) => url && url !== indexUrl && url !== rootUrl)
        )
      );

      // Core hashed JS/CSS assets must cache cleanly; fail install otherwise.
      await Promise.all(
        coreAssets.map(async (url) => {
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res || !res.ok) {
            throw new Error(`[SW] Failed to precache core asset: ${url}`);
          }
          await cache.put(url, res);
        })
      );

      // Non-critical manifest/icon assets (deduplicated from core shell/assets).
      const cachedCoreSet = new Set([indexUrl, rootUrl, ...coreAssets]);
      const optionalUrls = OPTIONAL_ASSETS.map((p) => getRelativeUrl(p)).filter(
        (url) => !cachedCoreSet.has(url)
      );

      await Promise.all(
        optionalUrls.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'no-cache' });
            if (res && res.ok) {
              await cache.put(url, res);
            }
          } catch (err) {
            console.warn('[SW] Failed to precache optional asset:', url, err);
          }
        })
      );
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return undefined;
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // 1. Navigation / HTML Requests: Network-First with Cache Fallback
  // Guarantees that online users immediately receive new releases without needing
  // to clear browser data, unregister the service worker, or reinstall.
  if (
    event.request.mode === 'navigate' ||
    (event.request.headers.get('accept') &&
      event.request.headers.get('accept').includes('text/html'))
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const responseToCache = networkResponse.clone();
            event.waitUntil(
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(getRelativeUrl('./index.html'), responseToCache))
            );
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached =
            (await caches.match(getRelativeUrl('./index.html'))) ||
            (await caches.match(getRelativeUrl('./'))) ||
            (await caches.match(event.request));
          return (
            cached ||
            new Response('Offline - Laya Snapgrid', {
              status: 503,
              statusText: 'Service Unavailable',
              headers: { 'Content-Type': 'text/plain' },
            })
          );
        })
    );
    return;
  }

  // 2. Static Assets (JS, CSS, SVGs, Fonts): Cache-First with Network Fallback
  // Immutable hashed assets load instantly from cache, falling back to network.
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request)
        .then((networkResponse) => {
          if (
            !networkResponse ||
            networkResponse.status !== 200 ||
            networkResponse.type !== 'basic'
          ) {
            return networkResponse;
          }
          const responseToCache = networkResponse.clone();
          event.waitUntil(
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(event.request, responseToCache))
          );
          return networkResponse;
        })
        .catch(
          () =>
            new Response('Offline', {
              status: 503,
              statusText: 'Service Unavailable',
            })
        );
    })
  );
});
