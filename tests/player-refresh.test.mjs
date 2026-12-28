import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('initial station loading and periodic status refresh share one in-flight request guard', () => {
  assert.match(source, /stationRequestInFlight=false/);
  const load = source.slice(source.indexOf('async function loadStations()'), source.indexOf('function openLoginDialog'));
  assert.match(load, /if\(stationRequestInFlight\)return;/);
  assert.match(load, /finally\{\s*stationRequestInFlight=false;/);
  assert.equal((load.match(/AbortSignal\.timeout\(10000\)/g) || []).length, 3);
});

test('station status polling cannot start a second request while the first is pending', () => {
  const start = source.indexOf('async function refreshStationStatus()');
  const end = source.indexOf('async function loadAnnouncements(', start);
  const refresh = source.slice(start, end);
  assert.match(refresh, /if\(stationRequestInFlight\)return;/);
  assert.match(refresh, /finally\{\s*stationRequestInFlight=false;/);
});

test('background tabs skip periodic station status requests and refresh on return', () => {
  assert.match(source, /setInterval\(\(\)=>\{if\(!document\.hidden\)refreshStationStatus\(\);\},15000\)/);
  assert.match(source, /document\.addEventListener\('visibilitychange',\s*\(\)\s*=>\s*\{\s*if\(document\.hidden\)invalidateShareCatalog\(\);\s*else\s*\{\s*syncFavorites\(\);\s*refreshStationStatus\(\);\s*loadAnnouncements\(\);\s*\}\s*\}\s*\)/);
});

test('public announcement requests have a bounded network timeout', () => {
  const start = source.indexOf('async function loadAnnouncements(');
  const end = source.indexOf("if('serviceWorker'in navigator)", start);
  assert.match(source.slice(start, end), /AbortSignal\.timeout\(10000\)/);
});


test('announcement responses from a previously selected company are discarded', () => {
  const start = source.indexOf('async function loadAnnouncements(');
  const end = source.indexOf("if('serviceWorker'in navigator)", start);
  const loader = source.slice(start, end);
  assert.match(source, /announcementRequestSequence=0/);
  assert.match(loader, /const requestSequence=\+\+announcementRequestSequence/);
  assert.match(loader, /requestSequence!==announcementRequestSequence/);
  assert.match(loader, /companySlug!==scopedAlias\(selected\?\.company_slug,selected\?\.companySlug\)/);
  assert.match(loader, /const companyId=scopedAlias\(selected\?\.company_id,selected\?\.companyId\)/);
});

test('clearing the selected station invalidates pending announcement requests', () => {
  const loader = source.slice(source.indexOf('async function loadAnnouncements('), source.indexOf("if('serviceWorker'in navigator)"));
  assert.match(loader, /const requestSequence=\+\+announcementRequestSequence/);
  assert.match(loader, /if\(!companySlug\)\{/);
  assert.match(loader, /if\(!companySlug\)\{\s*clearManualAnnouncementList\(\);\s*return;/);
  assert.match(source, /function clearManualAnnouncementList\(\)[\s\S]*?detachManualAnnouncements\(list\);[\s\S]*?list\.innerHTML='';/);
});


test('local listener mode mirrors public announcement publication and scheduling rules', () => {
  const start = source.indexOf('async function loadAnnouncements(');
  const end = source.indexOf("if('serviceWorker'in navigator)", start);
  const loader = source.slice(start, end);
  assert.match(loader, /\['approved','scheduled','published'\]\.includes\(a\.status\)/);
  assert.match(loader, /!a\.scheduled_at\|\|new Date\(a\.scheduled_at\)\.getTime\(\)<=Date\.now\(\)/);
});


test('scheduled announcements refresh periodically and when the listener returns to the page', () => {
  assert.match(source, /window\.setInterval\(\(\)=>\{if\(!document\.hidden\)loadAnnouncements\(\);\},60000\)/);
  assert.match(source, /document\.addEventListener\('visibilitychange',\s*\(\)\s*=>\s*\{\s*if\(document\.hidden\)invalidateShareCatalog\(\);\s*else\s*\{\s*syncFavorites\(\);\s*refreshStationStatus\(\);\s*loadAnnouncements\(\);\s*\}\s*\}\s*\)/);
});
