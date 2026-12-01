import net from 'node:net';

export function isSafeHttpUrl(value) {
  try { const url = new URL(value); return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname) && !url.username && !url.password; }
  catch { return false; }
}

export function isSafeHttpsUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password; }
  catch { return false; }
}

export function isValidDateOnly(value) { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const parsed = new Date(value + 'T00:00:00.000Z'); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value; }

export function isValidIsoTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/i);
  if (!match || !isValidDateOnly(match[1])) return false;
  const hour = Number(match[2]), minute = Number(match[3]), second = Number(match[4] || 0);
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (match[6].toUpperCase() !== 'Z') {
    const offsetHour = Number(match[6].slice(1, 3));
    const offsetMinute = Number(match[6].slice(4, 6));
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return false;
  }
  return Number.isFinite(Date.parse(value));
}

export function canBroadcastTrack(track, now = new Date()) {
  if (!track || track.is_active === false) return { allowed: false, reason: 'Track is inactive.' };
  if (track.license_verified !== true) return { allowed: false, reason: 'License has not been verified.' };
  if (track.commercial_allowed !== true) return { allowed: false, reason: 'Commercial broadcast rights are not confirmed.' };
  if (track.streaming_allowed !== true) return { allowed: false, reason: 'Internet streaming rights are not confirmed.' };
  if (!track.license_type || !String(track.license_type).trim()) return { allowed: false, reason: 'License type is missing.' };
  if (!isSafeHttpsUrl(track.license_proof_url)) return { allowed: false, reason: 'A valid HTTPS license proof URL is required.' };
  if (!track.rights_holder || !String(track.rights_holder).trim()) return { allowed: false, reason: 'Rights holder is missing.' };
  if (typeof track.audio_file_path !== 'string' || !/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(track.audio_file_path)) return { allowed: false, reason: 'A normalized managed MP3 upload is required for live broadcasting.' };
  if (track.license_expires_at) {
    const expiryDate = String(track.license_expires_at).slice(0, 10);
    if (!isValidDateOnly(expiryDate) || expiryDate < now.toISOString().slice(0, 10)) {
      return { allowed: false, reason: 'License is expired or has an invalid date.' };
    }
  }
  return { allowed: true, reason: 'Rights metadata passed the configured checks. Human review of the proof is still required.' };
}

function isPrivateIPv4(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  return p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && ((p[1] === 0 && (p[2] === 0 || p[2] === 2)) || (p[1] === 2 && p[2] === 0) || p[1] === 168 || (p[1] === 88 && p[2] === 99) || (p[1] === 31 && p[2] === 196) || (p[1] === 52 && p[2] === 193) || (p[1] === 175 && p[2] === 48))) ||
    (p[0] === 198 && ((p[1] === 18 || p[1] === 19) || (p[1] === 51 && p[2] === 100))) ||
    (p[0] === 203 && p[1] === 0 && p[2] === 113) ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
}

function isPrivateIPv6(host) {
  const h = host.toLowerCase();
  // URL.hostname canonicalizes IPv4-mapped IPv6 literals to hexadecimal
  // (for example, ::ffff:127.0.0.1 becomes ::ffff:7f00:1).
  // Reject the entire mapped range rather than risk bypassing IPv4 checks.
  if (h.startsWith('::ffff:')) return true;
  const parts = h.split(':');
  const first = Number.parseInt(parts[0] || '0', 16);
  const second = Number.parseInt(parts[1] || '0', 16);
  if (first < 0x2000 || first > 0x3fff || (first === 0x2001 && second <= 0x01ff) ||
      h.startsWith('2001:db8:') || first === 0x2002 || (first === 0x3fff && second <= 0x0fff)) return true;
  return false;
}

export function validateFeedUrl(value) {
  let url;
  try { url = new URL(value); } catch { return { valid: false, reason: 'Invalid URL.' }; }
  if (url.protocol !== 'https:') return { valid: false, reason: 'Only HTTPS feeds are accepted.' };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return { valid: false, reason: 'Local and private hosts are not allowed.' };
  }
  const ipType = net.isIP(host);
  if (ipType === 4 && isPrivateIPv4(host)) return { valid: false, reason: 'Private IP addresses are not allowed.' };
  if (ipType === 6 && isPrivateIPv6(host)) {
    return { valid: false, reason: 'Private IP addresses are not allowed.' };
  }
  url.username = '';
  url.password = '';
  return { valid: true, url: url.toString() };
}

export function normalizeInformationTranslations(input) {
  const values = {};
  for (const language of ['tg', 'ru', 'en']) {
    for (const [field, limit] of [['title', 500], ['body', 5000]]) {
      const key = field + '_' + language;
      const value = input?.[key];
      if (value === undefined || value === null) {
        values[key] = null;
        continue;
      }
      if (typeof value !== 'string') {
        return { valid: false, reason: 'Translation fields must be text.' };
      }
      values[key] = value.trim().slice(0, limit);
    }
  }
  return { valid: true, values };
}

export function normalizeAnnouncementTranslations(input) {
  const values = {};
  for (const language of ['tg', 'ru', 'en']) {
    for (const [field, limit] of [['title', 300], ['body', 5000]]) {
      const key = field + '_' + language;
      if (!Object.prototype.hasOwnProperty.call(input || {}, key)) continue;
      const value = input[key];
      if (typeof value !== 'string') {
        return { valid: false, reason: 'Announcement translation fields must be text.' };
      }
      values[key] = value.trim().slice(0, limit);
    }
  }
  return { valid: true, values };
}

export function normalizeTrackUpdate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, reason: 'Track update must be a JSON object.' };
  }
  const values = {};
  const fields = [
    ['title', 200, false], ['artist', 200, false], ['composer', 200, true], ['album', 200, true],
    ['category', 80, true], ['audio_url', 1000, true], ['license_type', 80, false],
    ['license_source', 500, true], ['license_proof_url', 1000, true],
    ['license_expires_at', 10, true], ['rights_holder', 200, true]
  ];
  for (const [key, limit, optional] of fields) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
    let value = input[key];
    if (value === null && optional) value = '';
    if (typeof value !== 'string') return { valid: false, reason: 'Track metadata fields must be text.' };
    value = value.trim();
    if (!optional && !value) return { valid: false, reason: key.replaceAll('_', ' ') + ' is required.' };
    if (key === 'license_expires_at' && value && !isValidDateOnly(value)) return { valid: false, reason: 'License expiry must be a real calendar date in YYYY-MM-DD format.' };
    if (key === 'license_proof_url' && value && !isSafeHttpsUrl(value)) return { valid: false, reason: 'License proof URL must use HTTPS and must not contain credentials.' };
    if (key === 'audio_url' && value && !isSafeHttpUrl(value)) return { valid: false, reason: 'Reference audio URL must use HTTP(S) and must not contain credentials.' };
    if (key === 'category') values.category = !value || value.toLowerCase() === 'uncategorized' ? null : value.slice(0, limit);
    else if ((key === 'audio_url' || key === 'license_expires_at') && !value) values[key] = null;
    else values[key] = value.slice(0, limit);
  }
  for (const key of ['commercial_allowed', 'streaming_allowed', 'license_verified']) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
    if (typeof input[key] !== 'boolean') return { valid: false, reason: key.replaceAll('_', ' ') + ' must be a boolean.' };
    values[key] = input[key];
  }
  if (!Object.keys(values).length) return { valid: false, reason: 'No supported track fields were supplied.' };
  const rightsFields = ['license_type', 'license_source', 'license_proof_url', 'license_expires_at', 'rights_holder', 'commercial_allowed', 'streaming_allowed'];
  if (rightsFields.some(key => Object.prototype.hasOwnProperty.call(values, key)) && !Object.prototype.hasOwnProperty.call(values, 'license_verified')) values.license_verified = false;
  return { valid: true, values };
}

export function normalizeStationDescription(value) {
  if (value === undefined) return { valid: true, value: null };
  if (value === null) return { valid: true, value: '' };
  if (typeof value !== 'string') return { valid: false, reason: 'Station description must be text.' };
  return { valid: true, value: value.trim().slice(0, 1000) };
}

export function normalizeStationName(value) {
  if (value === undefined || value === null) return { valid: true, value: null };
  if (typeof value !== 'string') return { valid: false, reason: 'Station name must be text.' };
  const name = value.trim().slice(0, 120);
  if (!name) return { valid: false, reason: 'Station name is required.' };
  return { valid: true, value: name };
}
