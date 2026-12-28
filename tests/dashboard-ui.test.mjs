import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const dashboard = source;

test('a newer dashboard toast resets the previous dismissal timer', () => {
  assert.match(source, /let toastTimer=null/);
  assert.match(source, /clearTimeout\(toastTimer\);toastTimer=setTimeout\(\(\)=>el\.classList\.remove\('show'\),2600\)/);
});

test('local demo company creation always produces a non-empty unique fallback slug', () => {
  assert.match(source, /const id='c-'\+Date\.now\(\),slug=name\.trim\(\)[\s\S]*?\|\|'company-'\+id\.slice\(2\)/);
});

test('local information approval requires complete Tajik, Russian and English versions', () => {
  const review = source.slice(source.indexOf('async function reviewInformation('),source.indexOf('async function action('));
  assert.match(review,/for\(const l of \['tg','ru','en'\]\)/);
  assert.match(review,/if\(raw===null\|\|!current\(\)\)return/);
  assert.match(review,/!raw\.trim\(\)\|\|raw\.trim\(\)\.length>limit/);
  assert.match(review,/proposal\[k\]=raw\.trim\(\)/);
  assert.match(review,/if\(!ticket\.connection\)\{Object\.assign\(item,proposal\);save\(\);return;\}/);
});

test('local track rights reject impossible expiry dates instead of accepting normalized dates', () => {
  assert.match(source, /function validDateOnly\(value\)/);
  assert.match(source, /date\.toISOString\(\)\.slice\(0,10\)===value/);
  assert.match(source, /expiry===undefined\|\|\(expiry!==null&&expiry<new Date\(\)\.toISOString\(\)\.slice\(0,10\)\)/);
});


test('category filtering includes custom categories stored for the selected company', () => {
  assert.match(source, /function updateCategoryFilter\(\)/);
  assert.match(source, /state\.tracks\.filter\(t=>trackInCompany\(t,selectedCompany\(\),!!remote\)\)/);
  assert.match(source, /map\(trackCategory\)/);
  assert.match(source, /function trackInCompany\(t,company,shared\)/);
  assert.match(source, /updateCategoryFilter\(\);const q=\$\('trackSearch'\)/);
});


test('administrators can schedule, reschedule and cancel public announcements', () => {
  assert.match(source, /async function scheduleAnnouncement\(id\)/);
  assert.match(source, /status:'scheduled',scheduled_at:scheduledAt/);
  assert.match(source, /async function cancelAnnouncement\(id\)/);
  assert.match(source, /status:'cancelled'/);
  assert.match(source, /data-action.*schedule-announcement/);
  assert.match(source, /data-action.*cancel-announcement/);
});

test('announcement scheduling validates a future local date before sending UTC', () => {
  assert.match(source, /Local date and time \(YYYY-MM-DDTHH:mm\)/);
  assert.match(source, /date\.getTime\(\)<=Date\.now\(\)/);
  assert.match(source, /const scheduledAt=date\.toISOString\(\)/);
});


test('station administration can edit name, description and active state', () => {
  assert.match(source, /data-action.*edit-station/);
  assert.match(source, /async function editStation\(id,button\)/);
  assert.match(source, /if\(a==='edit-station'\)return editStation\(id,b\)/);
  assert.match(source, /Station description:/);
  assert.match(source, /is_active:isActive/);
});

test('remote feed sources show the collector last-check time and escaped failure details', () => {
  assert.match(dashboard, /lastCheckedAt:s\.last_checked_at,lastError:s\.last_error/);
  assert.match(dashboard, /Last checked/);
  assert.match(dashboard, /Not checked yet/);
  assert.match(dashboard, /escape\(s\.lastError\)/);
  assert.match(dashboard, /Collector error/);
});

test('announcement management shows TTS generation, retry and per-language readiness without exposing raw errors', () => {
  assert.match(dashboard, /a\.audio_files/);
  assert.match(dashboard, /ttsAudioReady/);
  assert.match(dashboard, /ttsAudioPending/);
  assert.match(dashboard, /ttsAudioRetry/);
  assert.match(dashboard, /ttsAudioError/);
  assert.match(dashboard, /languages\.map\(language=>language\.toUpperCase\(\)\)/);
  assert.doesNotMatch(dashboard, /escape\(a\.tts_last_error\)/);
});

test('admin station live state refreshes while overview or station management is visible', () => {
  assert.match(dashboard, /async function refreshStations\(\)/);
  assert.match(dashboard, /state\.stations=rows\.map\(row=>\(\{\.\.\.row,companyId:ticket\.scope\.company/);
  assert.match(dashboard, /renderStations\(\);renderOverview\(\)/);
  assert.match(dashboard, /activePage==='overview'\|\|activePage==='stations'/);
  assert.match(dashboard, /stationStatusRequestInFlight/);
});

test('overview reports API/database and Icecast readiness independently', () => {
  assert.match(dashboard, /api\('\/api\/v1\/health'\)/);
  // Legacy health booleans are independent observations, not proof of public playback.
  assert.match(dashboard, /health\?\.ok===true\?tr\('apiObserved'\):health\?\.ok===false\?tr\('unavailable'\):tr\('healthUnknown'\)/);
  assert.match(dashboard, /health\?\.streaming_ready===true\?tr\('httpObserved'\):health\?\.streaming_ready===false\?tr\('unavailable'\):tr\('healthUnknown'\)/);
  assert.match(dashboard, /\[tr\('publicPlayback'\),tr\('playbackUnchecked'\)\]/);
  assert.match(dashboard, /apiDatabase/);
  assert.match(dashboard, /streamingEngine/);
  assert.match(dashboard, /activePage==='overview'\)refreshHealth\(\)/);
});

test('information queue shows TTS readiness and retry state without rendering raw provider errors', () => {
  assert.match(dashboard, /const files=i\.audio_files/);
  assert.match(dashboard, /i\.tts_retry_at/);
  assert.match(dashboard, /i\.tts_last_error\?tr\('ttsAudioError'\)/);
  assert.match(dashboard, /languages\.length===3\?tr\('ttsAudioReady'\)/);
  assert.doesNotMatch(dashboard, /escape\(i\.tts_last_error\)/);
});

test('feed source health becomes stale after 24 hours and exposes a translated freshness badge', () => {
  assert.match(dashboard, /Date\.now\(\)-checkedAt>24\*60\*60\*1000/);
  assert.match(dashboard, /sourceHealthy/);
  assert.match(dashboard, /sourceStale/);
  assert.match(dashboard, /sourceNeverChecked/);
  assert.match(dashboard, /freshnessTone/);
});


test('admin API preserves HTTP status, refreshes stale edits and loads company audit activity', () => {
  assert.match(dashboard, /error\.status=response\.status/);
  const refreshes = [...dashboard.matchAll(/if\(remote&&error\.status===409\)void refreshRemote\(\);toast\(error\.message\)/g)];
  assert.equal(refreshes.length, 4);
  const trackEdit=dashboard.slice(dashboard.indexOf('async function editTrack('),dashboard.indexOf('async function editAnnouncement('));
  assert.match(trackEdit,/if\(!current\(\)\)return;/);
  assert.match(trackEdit,/if\(response\.redirected===false&&response\.status===409\)/);
  assert.match(trackEdit,/await refreshRemote\(\)/);
  assert.match(trackEdit,/trackEditConflict/);
  const expiry=dashboard.slice(dashboard.indexOf('async function setAnnouncementExpiry('),dashboard.indexOf('let activeAnnouncementApproval='));
  assert.match(expiry,/if\(response\.redirected===false&&response\.status===409\)\{reload\(\);return;\}/);
  assert.match(expiry,/cache:'no-store',redirect:'error'/);
  assert.match(expiry,/if\(scopeCurrent\(\)\)toast\(tr\(refreshed\?'expiryUpdated':'expirySavedRefresh'\)\)/);
  const station=dashboard.slice(dashboard.indexOf('async function submitStationEdit('),dashboard.indexOf('async function editStation('));
  assert.match(station,/conflict=response.status===409/);
  assert.match(station,/await refreshEditedStationRows\(operation,marker\)/);
  assert.match(station,/stationSettingsStale/);
  const schedule=dashboard.slice(dashboard.indexOf('async function scheduleAnnouncement('),dashboard.indexOf('async function cancelAnnouncement('));
  assert.match(schedule,/if\(scopeCurrent\(\)\)\{if\(ticket\.connection&&error\.status===409\)void refreshRemote\(\);toast\(error\.message\)/);
  assert.match(dashboard, /api\/v1\/admin\/audit-logs\?limit=50&offset=0/);
});
