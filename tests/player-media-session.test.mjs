import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('listener publishes the selected station through the Media Session API', () => {
  const sync = source.slice(source.indexOf('function syncMediaSession()'), source.indexOf('function updatePlayerState()'));
  assert.match(sync, /new MediaMetadata\(/);
  assert.match(sync, /session\.metadata=/);
  assert.match(sync, /session\.playbackState=/);
});

test('lock-screen play and pause actions use the same listener controls', () => {
  assert.match(source, /setActionHandler\('play',\(\)=>\{void playRadio\(\);\}\)/);
  assert.match(source, /setActionHandler\('pause',pauseRadio\)/);
  assert.match(source, /async function playRadio\(\)/);
  assert.match(source, /function pauseRadio\(\)/);
});

test('station and audio lifecycle changes keep Media Session state synchronized', () => {
  assert.match(source, /function clearStation\(\)\{playbackAttempt\+=1;clearReconnect\(\);wantsPlayback=false;reconnectAttempts=0;resetAnnouncementState\(\);selected=null;syncMediaSession\(\)/);
  assert.match(source, /syncMediaSession\(\);\s*\}/);
  assert.match(source, /addEventListener\('playing',\(\)=>\{\s*if\(!confirmRadio\(playbackAttempt\)\)return;\s*clearReconnect\(\);reconnectAttempts=0;playbackFailureKey=null;updatePlayerState\(\);/);
  assert.match(source, /addEventListener\('pause',\(\)=>\{if\(\$\('radioAudio'\)\.paused\)suspendRadioConfirmation\(\);\}\)/);
  assert.match(source, /function suspendRadioConfirmation\(\)\{\s*confirmedRadioAttempt=null;pauseAnnouncementPlayback\(\);updatePlayerState\(\);/);
  const errorHandler = source.slice(source.indexOf("addEventListener('error'"), source.indexOf("addEventListener('playing'"));
  assert.match(errorHandler, /pauseAnnouncementPlayback\(\);/);
  assert.match(errorHandler, /handlePlaybackFailure\(null,playbackAttempt\);/);
  assert.match(errorHandler, /updatePlayerState\(\);/);
  const failureHandler = source.slice(source.indexOf('function handlePlaybackFailure('), source.indexOf('async function retryRadio('));
  assert.match(failureHandler, /updatePlayerState\(\);/);
});


test('player cancels rejected public API response bodies before offline fallback', () => {
  assert.match(source, /async function cancelResponseBody\(response\)/);
  assert.equal((source.match(/await cancelResponseBody\(/g) || []).length, 3);
});
