/**
 * WorkLog Pro — Service Worker
 * Handles offline caching and reliable app updates for installed PWA clients.
 */

const CACHE_VERSION = 'v10';
const STATIC_CACHE = `worklog-static-${CACHE_VERSION}`;
const API_CACHE = `worklog-api-${CACHE_VERSION}`;
const FRONTEND_SCOPE = '/frontend/';

const STATIC_ASSETS = [
  '/frontend/index.html',
  '/frontend/style.css',
  '/frontend/app.js',
  '/frontend/manifest.json',
  '/frontend/vendor/fontawesome/css/all.min.css',
  '/frontend/vendor/fontawesome/webfonts/fa-solid-900.woff2',
  '/frontend/vendor/pdfjs/pdf.min.mjs',
  '/frontend/vendor/pdfjs/pdf.worker.min.mjs',
  '/frontend/assets/icon-192.png',
  '/frontend/assets/icon-512.png',
  '/frontend/vendor/xlsx.full.min.js',
  '/frontend/vendor/pdf-lib.min.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key !== STATIC_CACHE && key !== API_CACHE)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const data = event.data || {};

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type !== 'SHOW_NOTIFICATION') return;

  const payload = data.payload || {};
  self.registration.showNotification(payload.title || 'WorkLog Pro', {
    body: payload.body || '',
    icon: '/frontend/assets/icon-192.png',
    badge: '/frontend/assets/icon-192.png',
    tag: payload.tag || `worklog-${Date.now()}`,
    data: {
      link: payload.link || '/frontend/index.html',
    },
  });
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const link = event.notification.data?.link || '/frontend/index.html';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      for (const client of windowClients) {
        client.postMessage({ type: 'OPEN_LINK', link });
        if ('focus' in client) return client.focus();
      }
      return clients.openWindow(link);
    })
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.pathname.startsWith('/backend/api/') || url.pathname.startsWith('/api/')) {
    if (request.method === 'GET') {
      event.respondWith(networkFirstAPI(request));
    }
    return;
  }

  if (request.mode === 'navigate' && url.pathname.startsWith(FRONTEND_SCOPE)) {
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (url.pathname.startsWith(FRONTEND_SCOPE)) {
    event.respondWith(staleWhileRevalidateStatic(request));
    return;
  }
});

async function networkFirstPage(request) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    const cache = await caches.open(STATIC_CACHE);
    cache.put('/frontend/index.html', response.clone());
    return response;
  } catch {
    return (await caches.match('/frontend/index.html')) || new Response('Offline', { status: 503 });
  }
}

async function staleWhileRevalidateStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  const networkPromise = fetch(request, { cache: 'no-store' })
    .then(response => {
      if (response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  return cached || networkPromise || new Response('Offline', { status: 503 });
}

async function networkFirstAPI(request) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response.ok) {
      const cache = await caches.open(API_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ status: 'error', message: 'Offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
