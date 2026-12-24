// Rights-aware scheduling preview only. No database, audio, child process or
// stream operations, and no substitute for operator authorization.
import { createHash } from 'node:crypto';
import { canBroadcastTrack } from '../../api/src/policy.js';
import { safeMount } from './broadcast-policy.js';

const MAX_SLOTS = 256;
const MAX_TRACKS = 10000;
const MAX_HISTORY = 1000;
const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const revision = value => Number.isSafeInteger(value) && value >= 0;
const localText = value => typeof value === 'string' ? value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ') : '';
function instant(value) {
  if (!Number.isSafeInteger(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && /^\d{4}-/.test(date.toISOString());
}
export class QueuePreviewError extends Error {
  constructor(code) { super(code); this.name = 'QueuePreviewError'; this.code = code; }
}
const fail = code => { throw new QueuePreviewError(code); };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function checkScope(scope) {
  const company = scope?.company, station = scope?.station;
  if (!company || !id(company.id) || company.is_active !== true ||
      !station || !id(station.id) || station.company_id !== company.id ||
      station.is_active !== true || !safeMount(station.slug) || !revision(scope.revision) ||
      !Array.isArray(scope.categories) || scope.categories.length > MAX_TRACKS) fail('invalid_scope');
  const categories = new Set(scope.categories
    .filter(row => row && row.company_id === company.id && id(row.id)).map(row => row.id));
  return {companyId:company.id, stationId:station.id, revision:scope.revision, categories};
}

function checkDemand(demand, scope, previous) {
  if (!demand || demand.companyId !== scope.companyId || demand.stationId !== scope.stationId) fail('scope_mismatch');
  if (demand.revision !== scope.revision) fail('stale_revision');
  if (!instant(demand.instantMs) || demand.instantMs <= previous) fail('invalid_or_unordered_instant');
  if (demand.kind === 'unscheduled' && demand.ruleId === null && demand.categoryId === null) return;
  if (demand.kind !== 'scheduled' || !id(demand.ruleId) || !scope.categories.has(demand.categoryId)) {
    fail('invalid_programme_demand');
  }
}

function eligibleInventory(tracks, scope, verifiedUploads) {
  const counts = new Map();
  for (const row of tracks) if (row && id(row.id)) counts.set(row.id, (counts.get(row.id) || 0) + 1);
  // An ambiguous duplicate ID never becomes eligible, even if one row looks valid.
  // File evidence is supplied by the trusted caller after checking managed audio.
  // No realpath/stat or fake audio is performed by this pure module.
  return tracks.filter(row => row && id(row.id) && counts.get(row.id) === 1 &&
    row.company_id === scope.companyId && row.is_active === true &&
    scope.categories.has(row.category_id) && typeof row.audio_file_path === 'string' &&
    verifiedUploads.get(row.id) === row.audio_file_path)
    .map(row => ({row, artist:localText(row.artist), title:localText(row.title)}))
    .sort((a,b) => a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0);
}

function priorPlayed(history, scope, start) {
  return history.filter(item => item && item.kind === 'played' &&
    item.companyId === scope.companyId && item.stationId === scope.stationId &&
    id(item.trackId) && instant(item.instantMs) && item.instantMs < start)
    .map(item => ({trackId:item.trackId,artist:localText(item.artist),title:localText(item.title),instantMs:item.instantMs}))
    .sort((a,b) => a.instantMs - b.instantMs || (a.trackId < b.trackId ? -1 : a.trackId > b.trackId ? 1 : 0));
}

function choose(pool, recent, seedMaterial) {
  const ids = new Set(recent.map(item => item.trackId));
  const artists = new Set(recent.map(item => item.artist).filter(Boolean));
  const titles = new Set(recent.map(item => item.title).filter(Boolean));
  const trackFresh = pool.filter(item => !ids.has(item.row.id));
  const allFresh = trackFresh.filter(item => (!item.artist || !artists.has(item.artist)) &&
    (!item.title || !titles.has(item.title)));
  const candidates = allFresh.length ? allFresh : trackFresh.length ? trackFresh : pool;
  const reason = allFresh.length ? 'repeat_window_respected' :
    trackFresh.length ? 'artist_or_title_repeat_relaxed' : 'track_repeat_relaxed';
  const slot = Number.parseInt(digest(seedMaterial).slice(0,8),16) % candidates.length;
  return {item:candidates[slot],reason};
}

/**
 * Plan at most 256 explicitly supplied UTC start instants from a trusted,
 * validated weekly-programme preview and current inventory snapshot.
 * Each decision is planned, not observed playback. The caller, not this
 * function, must authorize scope and refresh actual file/rights evidence.
 */
export function previewPlayout({scope, demands, tracks, verifiedUploads, history = [], seed = 'wayline', repeatWindow = 3} = {}) {
  const checked = checkScope(scope);
  if (!Array.isArray(demands) || !demands.length || demands.length > MAX_SLOTS ||
      !Array.isArray(tracks) || tracks.length > MAX_TRACKS ||
      !(verifiedUploads instanceof Map) || verifiedUploads.size > MAX_TRACKS ||
      !Array.isArray(history) || history.length > MAX_HISTORY ||
      typeof seed !== 'string' || !seed.length || seed.length > 128 ||
      !Number.isSafeInteger(repeatWindow) || repeatWindow < 1 || repeatWindow > 20) fail('invalid_preview_input');
  let previous = -Infinity;
  for (const demand of demands) {
    checkDemand(demand,checked,previous);
    previous = demand.instantMs;
  }
  const inventory = eligibleInventory(tracks,checked,verifiedUploads);
  const recent = priorPlayed(history,checked,demands[0].instantMs).slice(-repeatWindow);
  const entries = [];
  for (const demand of demands) {
    const common = {companyId:checked.companyId,stationId:checked.stationId,revision:checked.revision,
      instantMs:demand.instantMs,ruleId:demand.ruleId,categoryId:demand.categoryId};
    if (demand.kind === 'unscheduled') {
      entries.push(Object.freeze({...common,kind:'standby',trackId:null,reason:'unscheduled'}));
      continue;
    }
    // Rights expiry is tested at the intended UTC start, never today's time or
    // just the time that the catalogue was read.
    const pool = inventory.filter(item => item.row.category_id === demand.categoryId &&
      canBroadcastTrack(item.row,new Date(demand.instantMs)).allowed);
    if (!pool.length) {
      entries.push(Object.freeze({...common,kind:'standby',trackId:null,reason:'no_eligible_track'}));
      continue;
    }
    const {item,reason} = choose(pool,recent,[seed,checked.companyId,checked.stationId,
      checked.revision,demand.instantMs,demand.ruleId,demand.categoryId]);
    entries.push(Object.freeze({...common,kind:'planned_track',trackId:item.row.id,reason}));
    recent.push({trackId:item.row.id,artist:item.artist,title:item.title,instantMs:demand.instantMs});
    if (recent.length > repeatWindow) recent.shift();
  }
  return Object.freeze({kind:'preview',entries:Object.freeze(entries),
    signature:digest(['queue-preview-v1',repeatWindow,entries])});
}
