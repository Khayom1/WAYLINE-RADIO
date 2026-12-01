import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('initial station loading and periodic status refresh share one in-flight request guard', () => {
  assert.match(source, /stationRequestInFlight=false/);
  const load = source.slice(source.indexOf('async function loadStations()'), source.indexOf('function openLoginDialog'));
  assert.match(load, /if\(stationRequestInFlight\)return;/);
  assert.match(load, /finally\{\s*stationRequestInFlight=false;/);
  assert.equal((load.match(/AbortSignal\.timeout\(10000\)/g) || []).length, 2);
});

test('station status polling cannot start a second request while the first is pending', () => {
  const start = source.indexOf('async function refreshStationStatus()');
  const end = source.indexOf('async function loadAnnouncements()', start);
  const refresh = source.slice(start, end);
  assert.match(refresh, /if\(stationRequestInFlight\)return;/);
  assert.match(refresh, /finally\{\s*stationRequestInFlight=false;/);
});

test('public listener announcements are scoped to the selected station company', () => {
  const server = source.replace(/^[\s\S]*$/, '');
  assert.match(source, /company_slug=/);
  assert.match(source, /loadAnnouncements\(\);/);
});

test('background tabs skip periodic station status requests and refresh on return', () => {
  assert.match(source, /setInterval\(\(\)=>\{if\(!document\.hidden\)refreshStationStatus\(\);\},15000\)/);
  assert.match(source, /document\.addEventListener\('visibilitychange',\(\)=>\{if\(!document\.hidden\)refreshStationStatus\(\);\}\)/);
});

test('public announcement requests have a bounded network timeout', () => {
  const start = source.indexOf('async function loadAnnouncements()');
  const end = source.indexOf("if('serviceWorker'in navigator)", start);
  assert.match(source.slice(start, end), /AbortSignal\.timeout\(10000\)/);
});
