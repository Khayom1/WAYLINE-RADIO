// Review-only pure simulation. This module must not be used as broadcast admission.
// No clock read, media path resolution, process, database or network operation.
import { createHash } from 'node:crypto';
import { canBroadcastTrack, isValidDateOnly } from '../../api/src/policy.js';

const MODE = 'offline-rundown-v1';
const MAX_CANDIDATES = 512;
const MAX_ENTRIES = 256;
const MAX_WINDOW_MS = 24 * 60 * 60 * 1000;
const MIN_DURATION_MS = 1000;
const MAX_DURATION_MS = 6 * 60 * 60 * 1000;
const MAX_TIME_MS = 253402300799999; // 9999-12-31T23:59:59.999Z
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STATION = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MANAGED_PATH = /^uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$/;
const REVISION = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const REQUEST_KEYS = new Set(['scope','as_of_ms','start_ms','end_ms','schedule_revision','inventory_revision','inventory','track_ids','max_entries']);
const SCOPE_KEYS = new Set(['company_id','station_slug','company_active','station_active','companyId','stationSlug','companyActive','stationActive']);
const ROW_ALIASES = [
  ['is_active','isActive'], ['duration_ms','durationMs'], ['license_verified','licenseVerified'],
  ['commercial_allowed','commercialAllowed'], ['streaming_allowed','streamingAllowed'],
  ['license_type','licenseType'], ['license_proof_url','licenseProof'], ['license_proof_url','licenseProofUrl'],
  ['rights_holder','rightsHolder'], ['license_expires_at','licenseExpiresAt'], ['license_expires_at','expires'],
  ['audio_file_path','audioFilePath']
];
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const plain = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const get = (object, key) => {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  return descriptor && 'value' in descriptor ? descriptor.value : undefined;
};
const bool = value => typeof value === 'boolean';
const time = value => Number.isSafeInteger(value) && value >= 0 && value <= MAX_TIME_MS;
const bounded = (value, max) => typeof value === 'string' && value.length <= max && value.isWellFormed();
const full = (pattern, value) => typeof value === 'string' && pattern.exec(value)?.[0] === value;
const validUuid = value => full(UUID, value);
const validRevision = value => full(REVISION, value);
const repeatKey = value => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
const digest = value => createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');

function validateScope(value) {
  if (!plain(value) || Object.keys(value).some(key => !SCOPE_KEYS.has(key))) throw new TypeError('Invalid rundown scope.');
  const companyId = get(value, 'company_id'), stationSlug = get(value, 'station_slug');
  const companyActive = get(value, 'company_active'), stationActive = get(value, 'station_active');
  if (!validUuid(companyId) || !full(STATION, stationSlug) ||
      !bool(companyActive) || !bool(stationActive) ||
      (own(value, 'companyId') && get(value, 'companyId') !== companyId) ||
      (own(value, 'stationSlug') && get(value, 'stationSlug') !== stationSlug) ||
      (own(value, 'companyActive') && get(value, 'companyActive') !== companyActive) ||
      (own(value, 'stationActive') && get(value, 'stationActive') !== stationActive)) {
    throw new TypeError('Invalid or inconsistent rundown scope.');
  }
  return { companyId, stationSlug, companyActive, stationActive };
}

function scopedInventory(value, scope) {
  if (!Array.isArray(value) || value.length > MAX_CANDIDATES) {
    throw new TypeError('Invalid or oversized rundown inventory.');
  }
  const records = new Map();
  for (let index = 0; index < value.length; index++) {
    const row = get(value, String(index));
    if (!plain(row)) throw new TypeError('Invalid rundown inventory row.');
    // Reject the whole mixed-tenant/aliased snapshot; never expose a foreign row or
    // silently change the configured playlist by discarding a foreign candidate.
    if (get(row, 'company_id') !== scope.companyId ||
        (own(row, 'companyId') && get(row, 'companyId') !== scope.companyId) ||
        (own(row, 'station_slug') && get(row, 'station_slug') !== scope.stationSlug) ||
        (own(row, 'stationSlug') && get(row, 'stationSlug') !== scope.stationSlug)) {
      throw new TypeError('Rundown inventory scope mismatch.');
    }
    const id = get(row, 'id');
    if (!validUuid(id) || records.has(id)) throw new TypeError('Invalid or duplicate rundown track identity.');
    records.set(id, row);
  }
  return records;
}

function configuredOrder(input, records) {
  if (!own(input, 'track_ids')) return [...records.keys()].sort();
  const order = get(input, 'track_ids');
  if (!Array.isArray(order) || order.length > MAX_CANDIDATES) throw new TypeError('Invalid rundown track order.');
  const seen = new Set(), result = [];
  for (let index = 0; index < order.length; index++) {
    const id = get(order, String(index));
    if (!validUuid(id) || seen.has(id) || !records.has(id)) throw new TypeError('Invalid or unavailable rundown track identity.');
    seen.add(id);
    result.push(id);
  }
  return result;
}

function candidate(id, row) {
  // Actual database columns are canonical; a UI-normalized representation
  // is not allowed to contradict an explicitly supplied matching alias.
  if (ROW_ALIASES.some(([canonical, alias]) => own(row, alias) && get(row, alias) !== get(row, canonical))) {
    return { id, excluded: 'metadata_invalid' };
  }
  const active = get(row, 'is_active');
  if (!bool(active)) return { id, excluded: 'metadata_invalid' };
  if (!active) return { id, excluded: 'inactive' };
  const title = get(row, 'title'), artist = get(row, 'artist');
  const duration = get(row, 'duration_ms');
  if (!Number.isSafeInteger(duration) || duration < MIN_DURATION_MS || duration > MAX_DURATION_MS) {
    return { id, excluded: 'duration_unavailable' };
  }
  if (!bounded(title, 200) || !bounded(artist, 200) || !title.trim() || !artist.trim()) {
    return { id, excluded: 'metadata_invalid' };
  }
  const licenseType = get(row, 'license_type'), proof = get(row, 'license_proof_url');
  const holder = get(row, 'rights_holder'), path = get(row, 'audio_file_path');
  const expiry = get(row, 'license_expires_at');
  const verified = get(row, 'license_verified'), commercial = get(row, 'commercial_allowed'), streaming = get(row, 'streaming_allowed');
  if (!bounded(licenseType, 80) || !bounded(proof, 1000) || !bounded(holder, 200) ||
      !bounded(path, 48) || !full(MANAGED_PATH, path) || !bool(verified) || !bool(commercial) || !bool(streaming) ||
      !(expiry === null || (typeof expiry === 'string' && expiry.length === 10 && isValidDateOnly(expiry)))) {
    return { id, excluded: 'metadata_invalid' };
  }
  const rights = {
    is_active: active, license_verified: verified, commercial_allowed: commercial,
    streaming_allowed: streaming, license_type: licenseType, license_proof_url: proof,
    rights_holder: holder, audio_file_path: path, license_expires_at: expiry
  };
  // The plan records a normalized repeat key, not a display name change. Hash
  // the considered canonical facts for reproducibility; do not return proofs, paths or titles.
  const artistKey = repeatKey(artist), titleKey = repeatKey(title);
  if (!artistKey || !titleKey) return { id, excluded: 'metadata_invalid' };
  return { id, duration, artistKey, titleKey, rights,
    fingerprint: [id, duration, title, artist, active, verified, commercial, streaming,
      licenseType, proof, holder, path, expiry] };
}

function rightsAt(row, instant) {
  return canBroadcastTrack(row.rights, new Date(instant)).allowed === true;
}

/**
 * Preview a single resolved UTC window, as a simulation only.
 *
 * Inputs are a bounded JSON-shaped scoped inventory snapshot and explicit
 * metadata (including duration_ms supplied by a future managed-media probe;
 * no duration inferred from file size). No current database adapter/clock/
 * playback integration. A future scheduler must resolve weekly/timezone
 * windows independently and reauthorize actual entries at dispatch.
 */
export function planOfflineRundown(input) {
  if (!plain(input) || Object.keys(input).some(key => !REQUEST_KEYS.has(key))) throw new TypeError('Invalid rundown request.');
  const scope = validateScope(get(input, 'scope'));
  const asOf = get(input, 'as_of_ms'), start = get(input, 'start_ms'), end = get(input, 'end_ms');
  const scheduleRevision = get(input, 'schedule_revision'), inventoryRevision = get(input, 'inventory_revision');
  const maxEntries = own(input, 'max_entries') ? get(input, 'max_entries') : MAX_ENTRIES;
  if (!time(asOf) || !time(start) || !time(end) || start < asOf || end <= start || end - start > MAX_WINDOW_MS ||
      !validRevision(scheduleRevision) || !validRevision(inventoryRevision) ||
      !Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > MAX_ENTRIES) {
    throw new TypeError('Invalid rundown window, revision or entry limit.');
  }
  const records = scopedInventory(get(input, 'inventory'), scope);
  const order = configuredOrder(input, records);
  const candidates = order.map(id => candidate(id, records.get(id)));
  const declaredSources = new Set();
  for (const row of candidates) {
    if (row.excluded) continue;
    // Distinct track IDs must not schedule the same declared managed file
    // identity twice. This does not infer recording equality across uploads.
    const source = row.rights.audio_file_path;
    if (declaredSources.has(source)) throw new TypeError('Duplicate declared media identity in rundown.');
    declaredSources.add(source);
  }
  const exclusions = [], entries = [];
  let cursor = start, previous = null, standbyReason = null, pending = [];
  const exclude = (row, reason) => exclusions.push({ track_id: row.id, reason });

  if (!scope.companyActive || !scope.stationActive) {
    standbyReason = !scope.companyActive ? 'company_inactive' : 'station_inactive';
  } else if (!order.length) {
    standbyReason = 'playlist_empty';
  } else {
    for (const row of candidates) {
      if (row.excluded) exclude(row, row.excluded);
      else pending.push(row);
    }

    while (cursor < end && entries.length < maxEntries && pending.length) {
      const eligible = [];
      for (const row of pending) {
        const finish = cursor + row.duration;
        if (finish > end) exclude(row, 'window_too_short');
        else if (!rightsAt(row, cursor) || !rightsAt(row, finish - 1)) exclude(row, 'rights_not_confirmed_for_slot');
        else eligible.push(row);
      }
      pending = eligible;
      if (!pending.length) break;
      // Stable configured order; avoid both adjacent artist and title repeats
      // where feasible. There is no implied earlier playback history.
      const preferred = previous === null ? 0 :
        pending.findIndex(row => row.artistKey !== previous.artistKey && row.titleKey !== previous.titleKey);
      const choice = pending.splice(preferred < 0 ? 0 : preferred, 1)[0];
      const finish = cursor + choice.duration;
      entries.push({
        track_id: choice.id, start_ms: cursor, end_ms: finish,
        reason: previous === null ? 'first_eligible' : preferred < 0 ? 'repeat_unavoidable' : 'different_artist_and_title'
      });
      cursor = finish;
      previous = choice;
    }

    if (cursor < end) standbyReason = entries.length >= maxEntries && pending.length ? 'entry_limit' :
      entries.length === order.length ? 'inventory_exhausted' : 'no_eligible_track_fits';
  }

  const standby = cursor < end ? { start_ms: cursor, end_ms: end, reason: standbyReason } : null;
  // Signature is an integrity/comparison aid, not authorization, not a
  // provider receipt, and not the live worker's existing membership signature.
  const fingerprint = digest([MODE, scope.companyId, scope.stationSlug, scope.companyActive, scope.stationActive,
    asOf, start, end, scheduleRevision, inventoryRevision, maxEntries,
    candidates.map(row => row.excluded ? [row.id, row.excluded] : row.fingerprint),
    entries.map(row => [row.track_id, row.start_ms, row.end_ms, row.reason]),
    exclusions.map(row => [row.track_id, row.reason]), standby ? [standby.start_ms, standby.end_ms, standby.reason] : null]);

  return {
    mode: 'simulation-only', version: MODE, company_id: scope.companyId, station_slug: scope.stationSlug,
    schedule_revision: scheduleRevision, inventory_revision: inventoryRevision,
    as_of_ms: asOf, window: { start_ms: start, end_ms: end },
    entries, exclusions, standby, fingerprint
  };
}
