import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('admin navigation exposes an audience analytics page and accessible metric table', () => {
  assert.match(html, /data-page="analytics"/);
  assert.match(html, /id="analytics"/);
  assert.match(html, /id="analyticsRows"/);
  assert.match(html, /id="analyticsActive"/);
});

test('dashboard loads company-scoped analytics from the API and renders translated metrics', () => {
  assert.match(dashboard, /fetch\(apiBase\(\)\+'\/api\/v1\/admin\/analytics\?days='\+ticket\.days/);
  assert.match(dashboard, /state\.analytics=result/);
  assert.match(dashboard, /function renderAnalytics\(\)/);
  assert.match(dashboard, /active_listeners/);
  for (const language of ['Audience analytics','Аналитика аудитории','Таҳлили шунавандагон']) assert.ok(dashboard.includes(language));
});

test('audience analytics refresh only while the analytics page is visible and selected', () => {
  assert.match(dashboard, /if\(page==='analytics'&&remote\)refreshAnalytics\(\)/);
  assert.match(dashboard, /window\.setInterval\(\(\)=>\{if\(remote&&activePage==='analytics'&&!document\.hidden\)refreshAnalytics\(\);\},15000\)/);
  assert.match(dashboard, /if\(!document\.hidden&&remote\)\{if\(activePage==='analytics'\)refreshAnalytics\(\);/);
  assert.match(dashboard, /analyticsRequestInFlight/);
});

test('audience analytics can be exported as formula-safe CSV by read-only viewers', () => {
  assert.match(html, /data-action="export-analytics"/);
  assert.match(dashboard, /function exportAnalyticsCsv\(\)/);
  assert.match(dashboard, /const safe=\/\^\\s\*\[=\+\\-@\]\/\.test\(raw\)/);
  assert.match(dashboard, /a!=='export-analytics'&&!canEdit\(\)/);
  assert.match(dashboard, /URL\.revokeObjectURL\(url\)/);
});

test('analytics range selector requests bounded 7, 14 and 30 day windows and labels CSV exports', () => {
  assert.match(html, /id="analyticsRange"/);
  for (const value of ['7','14','30']) assert.match(html, new RegExp('option value="'+value+'"'));
  assert.match(dashboard, /const next=\[7,14,30\]\.includes\(value\)\?value:7/);
  assert.match(dashboard, /readAnalyticsSnapshot\(analyticsTicket\)/);
  assert.match(dashboard, /wayline-audience-analytics-'\+analyticsDays\+'-days-/);
});

test('analytics station filter scopes summary metrics and CSV export to the selected station', () => {
  assert.match(html, /id="analyticsStationFilter"/);
  assert.match(dashboard, /function filteredAnalyticsStations\(\)/);
  assert.match(dashboard, /all\.filter\(s=>s\.id===select\.value\)/);
  assert.match(dashboard, /stations=filteredAnalyticsStations\(\)/);
  assert.match(dashboard, /analyticsStationFilter'\)\.addEventListener\('change',renderAnalytics/);
});

test('analytics renders and exports a station-filtered daily listening trend', () => {
  assert.match(html, /id="analyticsDailyRows"/);
  assert.match(html, /data-i18n="dailyTrend"/);
  assert.match(dashboard, /data\?\.daily/);
  assert.match(dashboard, /item\.station_id===selectedStation/);
  assert.match(dashboard, /\['Daily trend'\]/);
});


test('analytics discards stale responses and queues a refresh when company or range changes', () => {
  assert.match(dashboard, /const scope=captureRemoteScope\(\),days=analyticsDays,rangeEpoch=analyticsRangeEpoch/);
  assert.match(dashboard, /ticket\.sequence===analyticsReadSequence&&ticket\.rangeEpoch===analyticsRangeEpoch/);
  assert.match(dashboard, /analyticsRequestKey/);
  assert.match(dashboard, /analyticsRefreshPending/);
});


test('full company refresh does not overwrite analytics for a newer selected range', () => {
  assert.match(dashboard, /requestedCompany=selectedCompany\(\),requestedDays=analyticsDays/);
  assert.match(dashboard, /readAnalyticsSnapshot\(analyticsTicket\)/);
  assert.match(dashboard, /acceptAnalytics\(analyticsTicket,analytics\)/);
});


test('analytics windows and reported active sessions are labeled without conflating periods or unique people',()=>{
 assert.match(html,/id="analyticsWindowNote"[^>]*data-i18n="analyticsWindowNote"/);
 assert.match(html,/data-i18n="analyticsDayUtc"/);
 assert.match(html,/data-i18n="analyticsActiveEvidence"/);
 for(const label of ['UTC calendar dates','календарные даты UTC','санаҳои тақвимии UTC','not unique people'])assert.ok(dashboard.includes(label));
});
