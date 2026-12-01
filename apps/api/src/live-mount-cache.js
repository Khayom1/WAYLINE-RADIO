export function createLiveMountCache(load, { ttlMs = 3000, staleTtlMs = 15000, now = Date.now } = {}) {
  if (typeof load !== 'function') throw new TypeError('A live-mount loader is required.');
  const ttl = Number.isFinite(ttlMs) ? Math.max(0, ttlMs) : 3000;
  const staleTtl = Number.isFinite(staleTtlMs) ? Math.max(0, staleTtlMs) : 15000;
  let cached = new Set();
  let expiresAt = 0;
  let staleUntil = 0;
  let pending = null;

  return async function getLiveMounts() {
    if (now() < expiresAt) return new Set(now() < staleUntil ? cached : []);

    if (!pending) {
      pending = Promise.resolve()
        .then(load)
        .then((mounts) => {
          cached = new Set(mounts || []);
          expiresAt = now() + ttl;
          staleUntil = expiresAt + staleTtl;
          return cached;
        })
        .catch(() => {
          expiresAt = now() + ttl;
          if (now() < staleUntil) return cached;
          cached = new Set();
          staleUntil = 0;
          return cached;
        })
        .finally(() => {
          pending = null;
        });
    }

    return new Set(await pending);
  };
}
