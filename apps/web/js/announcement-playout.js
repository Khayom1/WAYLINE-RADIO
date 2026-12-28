const LANGUAGES = new Set(['tg', 'ru', 'en']);

function timestamp(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return Date.parse(value);
}

// Public PostgreSQL timestamps serialize as UTC ISO strings. Missing/null
// expiry means no declared deadline; malformed explicit values fail closed.
export function announcementExpiryAllows(item, now = Date.now()) {
  if (!item || !Number.isFinite(now)) return false;
  const value = item.expires_at;
  if (value === null || value === undefined) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
  const expiry = Date.parse(value);
  return Number.isFinite(expiry) && new Date(expiry).toISOString() === (value.length === 20 ? value.slice(0,-1)+'.000Z' : value) && expiry > now;
}

export function selectAnnouncementCandidates(announcements, {
  language,
  sessionStartedAt,
  now = Date.now(),
  seenIds = new Set(),
  limit = 20
} = {}) {
  const started = timestamp(sessionStartedAt);
  const current = timestamp(now);
  const maximum = Number.isFinite(Number(limit)) ? Math.min(30, Math.max(1, Math.floor(Number(limit)))) : 20;
  if (!Array.isArray(announcements) || !LANGUAGES.has(language) ||
      !Number.isFinite(started) || !Number.isFinite(current) || !(seenIds instanceof Set)) return [];

  const eligible = announcements
    .filter(item => {
      if (!item || typeof item.id !== 'string' || !item.id || seenIds.has(item.id)) return false;
      if (!Array.isArray(item.audio_languages) || !item.audio_languages.includes(language)) return false;
      if (!announcementExpiryAllows(item, current)) return false;
      const announcedAt = timestamp(item.scheduled_at || item.published_at || item.created_at);
      return Number.isFinite(announcedAt) && announcedAt >= started - 5000 && announcedAt <= current;
    })
    .sort((a, b) => {
      const aPriority = Number.isInteger(Number(a.priority)) && Number(a.priority) >= 0 && Number(a.priority) <= 5 ? Number(a.priority) : 0;
      const bPriority = Number.isInteger(Number(b.priority)) && Number(b.priority) >= 0 && Number(b.priority) <= 5 ? Number(b.priority) : 0;
      if (aPriority !== bPriority) return bPriority - aPriority;
      const aTime = timestamp(a.scheduled_at || a.published_at || a.created_at);
      const bTime = timestamp(b.scheduled_at || b.published_at || b.created_at);
      return aTime - bTime || a.id.localeCompare(b.id);
    });
  const selected = [];
  const queued = new Set();
  for (const item of eligible) {
    if (queued.has(item.id)) continue;
    queued.add(item.id);
    selected.push(item);
    if (selected.length === maximum) break;
  }
  return selected;
}

export function announcementRetryDelayMs(attempt) {
  const delays = [5000, 15000, 30000, 60000, 120000];
  const count = Number.isFinite(Number(attempt)) ? Math.max(1, Math.floor(Number(attempt))) : 1;
  return delays[Math.min(count - 1, delays.length - 1)];
}
