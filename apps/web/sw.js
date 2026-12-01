const CACHE='wayline-radio-shell-v3';const ASSETS=['/','/index.html','/admin','/admin/','/admin.html','/css/style.css','/css/admin.css','/js/player.js','/js/dashboard.js','/js/config.js','/manifest.webmanifest','/assets/favicon.svg'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  try {
    const cache=await caches.open(CACHE);
    await cache.addAll(ASSETS);
  } catch {
    // Offline caching is optional; storage failures must not block activation.
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('wayline-radio-shell-') && key !== CACHE)
      .map(key => caches.delete(key)));
  } catch {
    // Cache cleanup is optional; storage failures must not block activation.
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin ||
      url.pathname.startsWith('/api/') || url.pathname.startsWith('/stream/')) return;

  const shellAsset = ASSETS.includes(url.pathname);
  event.respondWith(
    fetch(event.request).then(async response => {
      if (response.ok && shellAsset) {
        // Cache storage is an optional offline enhancement. Quota or storage
        // failures must never discard a successful network response.
        try {
          const cache = await caches.open(CACHE);
          await cache.put(event.request, response.clone());
        } catch {
          // Keep the live response usable when the browser cannot cache it.
        }
      }
      return response;
    }).catch(async () => {
      try {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
      } catch {
        // Offline fallback remains available even if Cache Storage is blocked.
      }
      return new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } });
    })
  );
});
