import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const player = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('listener player retries interrupted streams with bounded exponential backoff', () => {
  assert.match(player, /function scheduleReconnect\(\)/);
  assert.match(player, /Math\.min\(60000,1000\*2\*\*Math\.min\(reconnectAttempts,6\)\)/);
  assert.match(player, /wantsPlayback/);
  assert.match(player, /streamReconnecting/);
});

test('manual pause and station changes cancel pending reconnect attempts', () => {
  assert.match(player, /function pauseRadio\(\)\{\s*playbackAttempt\+=1;wantsPlayback=false;clearReconnect\(\)/);
  assert.match(player, /function setStation\(s\)\{\s*playbackAttempt\+=1;clearReconnect\(\);wantsPlayback=false/);
  assert.match(player, /function clearStation\(\)\{playbackAttempt\+=1;clearReconnect\(\);wantsPlayback=false/);
});

test('managed streams resume after the station returns online when the listener requested playback', () => {
  assert.match(player, /if\(managed&&current\.is_live===true&&!wasManagedLive\)[\s\S]*?if\(wantsPlayback\)audio\.play\(\)\.catch\(\(\)=>scheduleReconnect\(\)\)/);
});

test('listener can cancel automatic reconnect while a managed station is offline', () => {
  assert.match(player, /ready=external\|\|managedLive\|\|wantsPlayback/);
  assert.match(player, /if\(wantsPlayback\)pauseRadio\(\);\s*else void playRadio\(\)/);
  assert.match(player, /playing\|\|wantsPlayback\?tx\('pause'\):tx\('play'\)/);
});

test('player pauses retry timers while offline and resumes reconnecting when network returns', () => {
  assert.match(player, /if\(!navigator\.onLine\)\{\$\('playerMessage'\)\.textContent=tx\('deviceOffline'\);return;\}/);
  assert.match(player, /addEventListener\('offline',\(\)=>\{clearReconnect\(\);if\(wantsPlayback\)/);
  assert.match(player, /addEventListener\('online',\(\)=>\{if\(wantsPlayback\)\{reconnectAttempts=0;scheduleReconnect\(\);\}/);
  assert.match(player, /deviceOffline/);
});


test('listener reconnect backoff adds equal jitter to avoid synchronized retry bursts', () => {
  assert.match(player, /const baseDelay=Math\.min\(60000,1000\*2\*\*Math\.min\(reconnectAttempts,6\)\)/);
  assert.match(player, /const delay=Math\.floor\(baseDelay\*\(0\.5\+Math\.random\(\)\*0\.5\)\)/);
});

test('rejected play requests release the pending playback intent when the browser blocks playback', () => {
  assert.match(player, /let lang=[\\s\\S]*?wantsPlayback=false,playbackAttempt=0/);
  assert.match(player, /const attempt=\\+\\+playbackAttempt/);
  assert.match(player, /if\\(attempt!==playbackAttempt\\)return/);
  assert.match(player, /error\\?\\.name!=='NotAllowedError'/);
  assert.match(player, /if\\(!retryable\\)\\{wantsPlayback=false;clearReconnect\\(\\);\\}/);
  assert.match(player, /if\\(retryable&&wantsPlayback\\)scheduleReconnect\\(\\)/);
});

test('late play promise results are ignored after pause, station change or station removal', () => {
  assert.match(player, /function pauseRadio\\(\\)\\{\\s*playbackAttempt\\+=1/);
  assert.match(player, /function setStation\\(s\\)\\{\\s*playbackAttempt\\+=1/);
  assert.match(player, /function clearStation\\(\\)\\{playbackAttempt\\+=1/);
});
