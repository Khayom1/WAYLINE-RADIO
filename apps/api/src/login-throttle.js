export class LoginThrottle {
  constructor({ limit = 10, windowMs = 15 * 60 * 1000, maxEntries = 20000 } = {}) {
    this.limit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 10;
    this.windowMs = Number.isFinite(windowMs) ? Math.max(1000, Math.floor(windowMs)) : 15 * 60 * 1000;
    this.maxEntries = Number.isFinite(maxEntries) ? Math.max(1, Math.floor(maxEntries)) : 20000;
    this.pruneIntervalMs = Math.min(60_000, this.windowMs);
    this.nextPruneAt = 0;
    this.entries = new Map();
  }

  check(key, now = Date.now()) {
    const id = String(key || 'unknown');
    const entry = this.entries.get(id);
    if (!entry) return { allowed: true, remaining: this.limit, retryAfterMs: 0 };
    if (now - entry.since >= this.windowMs) {
      this.entries.delete(id);
      return { allowed: true, remaining: this.limit, retryAfterMs: 0 };
    }
    return {
      allowed: entry.count < this.limit,
      remaining: Math.max(0, this.limit - entry.count),
      retryAfterMs: Math.max(0, this.windowMs - (now - entry.since))
    };
  }

  recordFailure(key, now = Date.now()) {
    if (now >= this.nextPruneAt) {
      this.prune(now);
      this.nextPruneAt = now + this.pruneIntervalMs;
    }
    const id = String(key || 'unknown');
    let entry = this.entries.get(id);
    if (!entry || now - entry.since >= this.windowMs) {
      // Map#set does not refresh insertion order for an existing key. Delete
      // an expired bucket first so FIFO eviction treats this new window as
      // recently active rather than discarding it immediately.
      this.entries.delete(id);
      entry = { count: 0, since: now };
    }
    entry.count += 1;
    this.entries.set(id, entry);
    this.trim();
    return this.check(id, now);
  }

  reset(key) {
    this.entries.delete(String(key || 'unknown'));
  }

  prune(now = Date.now()) {
    for (const [key, entry] of this.entries) {
      if (now - entry.since >= this.windowMs) this.entries.delete(key);
    }
  }

  trim() {
    // Map iteration order is insertion order. Expired buckets are explicitly
    // deleted before re-insertion so FIFO eviction removes the oldest window,
    // not a client whose window has just reset.
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  get size() {
    return this.entries.size;
  }
}

export function clientAddress(request, trustedProxyHops = 0) {
  const remote = String(request?.socket?.remoteAddress || 'unknown');
  const numericHops = Number(trustedProxyHops);
  const hops = Number.isFinite(numericHops) ? Math.min(10, Math.max(0, Math.floor(numericHops))) : 0;
  if (!hops) return remote;
  const forwarded = request?.headers?.['x-forwarded-for'];
  if (typeof forwarded !== 'string') return remote;
  const chain = forwarded.split(',').map(value => value.trim()).filter(Boolean);
  if (chain.length < hops) return remote;
  return chain[chain.length - hops] || remote;
}

export function retryAfterSeconds(milliseconds) {
  const value = Number(milliseconds);
  return Number.isFinite(value) ? Math.max(1, Math.ceil(value / 1000)) : 1;
}

export async function readLoginBody(readBody, limiter, key, now = Date.now()) {
  try {
    return await readBody();
  } catch (error) {
    limiter.recordFailure(key, now);
    throw error;
  }
}
