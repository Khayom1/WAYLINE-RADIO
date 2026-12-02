const CACHE='wayline-radio-shell-v4';
const PRECACHE_MARKER='/__wayline-radio-precache-complete__';
const ASSETS=['/','/index.html','/admin','/admin/','/admin.html','/css/style.css','/css/admin.css','/js/player.js','/js/announcement-playout.js','/js/dashboard.js','/js/config.js','/manifest.webmanifest','/assets/favicon.svg'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  try {
    const cache=await caches.open(CACHE);
    await cache.addAll(ASSETS);
    await cache.put(PRECACHE_MARKER,new Response('complete',{headers:{'content-type':'text/plain'}}));
  } catch {
    // Keep the previous shell cache available when this version cannot be fully precached.
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  try {
    const cache = await caches.open(CACHE);
    const precacheComplete = await cache.match(PRECACHE_MARKER);
    if (precacheComplete) {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter(key => key.startsWith('wayline-radio-shell-') && key !== CACHE)
        .map(key => caches.delete(key)));
    }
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
        // Try the last complete shell cache below before returning Offline.
      }
      try {
        const previousCaches = (await caches.keys())
          .filter(key => key.startsWith('wayline-radio-shell-') && key !== CACHE)
          .reverse();
        for (const key of previousCaches) {
          try {
            const cache = await caches.open(key);
            const cached = await cache.match(event.request, { ignoreSearch: true });
            if (cached) return cached;
          } catch {
            // A single obsolete cache must not prevent checking the others.
          }
        }
      } catch {
        // Cache Storage may be unavailable entirely.
      }
      return new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } });
    })
  );
});
