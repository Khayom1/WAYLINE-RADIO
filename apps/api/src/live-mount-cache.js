export function createLiveMountCache(load, { ttlMs = 3000, now = Date.now } = {}) {
  if (typeof load !== 'function') throw new TypeError('A live-mount loader is required.');
  const ttl = Number.isFinite(ttlMs) ? Math.max(0, ttlMs) : 3000;
  let cached = new Set();
  let expiresAt = 0;
  let pending = null;

  return async function getLiveMounts() {
    if (now() < expiresAt) return new Set(cached);

    if (!pending) {
      pending = Promise.resolve()
        .then(load)
        .then((mounts) => {
          cached = new Set(mounts || []);
          expiresAt = now() + ttl;
          return cached;
        })
        .finally(() => {
          pending = null;
        });
    }

    // Keep the last successful snapshot if Icecast is temporarily unavailable.
    // Return a copy so callers cannot mutate the shared cache.
    return new Set(await pending.catch(() => cached));
  };
}
