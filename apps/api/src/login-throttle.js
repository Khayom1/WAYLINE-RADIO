export class LoginThrottle {
  constructor({ limit = 10, windowMs = 15 * 60 * 1000, maxEntries = 20000 } = {}) {
    this.limit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 10;
    this.windowMs = Number.isFinite(windowMs) ? Math.max(1000, Math.floor(windowMs)) : 15 * 60 * 1000;
    this.maxEntries = Number.isFinite(maxEntries) ? Math.max(1, Math.floor(maxEntries)) : 20000;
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
    this.prune(now);
    const id = String(key || 'unknown');
    let entry = this.entries.get(id);
    if (!entry || now - entry.since >= this.windowMs) entry = { count: 0, since: now };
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
    if (this.entries.size <= this.maxEntries) return;
    const oldest = [...this.entries.entries()].sort((a, b) => a[1].since - b[1].since);
    for (let index = 0; this.entries.size > this.maxEntries && index < oldest.length; index += 1) {
      this.entries.delete(oldest[index][0]);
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
