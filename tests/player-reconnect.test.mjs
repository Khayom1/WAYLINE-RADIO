import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
const first = source.indexOf('  function clearReconnect()');
const last = source.indexOf('  function autoAnnouncementsEnabled()', first);
assert.ok(first >= 0 && last > first);

function fixture(managed = false) {
  const timers = new Map(), handlers = new Map(), nodes = new Map();
  const playResults = [];
  let id = 0, attempts = 0;
  const url = managed ? '/stream/fixture' : 'https://radio.invalid/test';
  const audio = {
    src: url, paused: true, error: null,
    load(){ this.error = null; },
    pause(){ this.paused = true; },
    async play(){
      attempts++;
      const result = playResults.shift();
      if (result) await result(this);
      this.paused = false;
    },
    addEventListener(name, fn){ handlers.set('audio:' + name, fn); },
  };
  const $ = name => {
    if (name === 'radioAudio') return audio;
    if (!nodes.has(name)) nodes.set(name, {
      textContent: '',
      classList: { remove(){} },
      addEventListener(event, fn){ handlers.set(name + ':' + event, fn); },
    });
    return nodes.get(name);
  };
  const sandbox = {
    $, tx: key => key, navigator: { onLine: true }, AbortSignal,
    current: { slug: 'fixture', streamUrl: url, is_live: true },
    async fetch(){ return { ok: true, async json(){ return { stations: [sandbox.current] }; } }; },
    window: {
      setTimeout(fn){ timers.set(++id, fn); return id; },
      clearTimeout(timer){ timers.delete(timer); },
      addEventListener(name, fn){ handlers.set('window:' + name, fn); },
    },
    updatePlayerState(){ $('playerMessage').textContent = 'state'; },
    loadAnnouncements(){}, playNextAnnouncement(){}, pauseAnnouncementPlayback(){},
    renderCards(){}, cancelResponseBody(){},
  };
  const exposed = vm.runInNewContext(
    "let reconnectTimer=null,reconnectAttempts=0,wantsPlayback=false,playbackAttempt=0," +
    "announcementSessionStartedAt=null,stationRequestInFlight=false,stations=[]," +
    "selected={slug:'fixture',streamUrl:" + JSON.stringify(url) + ",is_live:" + (!managed) + "};\n" +
    source.slice(first, last) + "\n({playRadio,pauseRadio,refreshStationStatus,intent:()=>wantsPlayback})", sandbox
  );
  return {
    ...exposed, audio, playResults, timers, handlers,
    attempts: () => attempts, message: () => $('playerMessage').textContent,
    async retry(){
      assert.equal(timers.size, 1);
      const [key, run] = timers.entries().next().value;
      timers.delete(key);
      await run();
    },
  };
}

function reject(name, mediaCode) {
  return audio => {
    if (mediaCode) audio.error = { code: mediaCode };
    throw Object.assign(new Error('synthetic audio failure'), { name });
  };
}

for (const [name, code] of [['NotAllowedError', undefined], ['NotSupportedError', 4]]) {
  test('scheduled retry stops on ' + name + ' and requires an explicit new Play', async () => {
    const f = fixture();
    f.playResults.push(reject('NetworkError', 2), reject(name, code));
    assert.equal(f.attempts(), 0);
    await f.playRadio();
    await f.retry();
    assert.equal(f.attempts(), 2);
    assert.equal(f.intent(), false);
    assert.equal(f.timers.size, 0);
    assert.equal(f.message(), 'playbackError');
    f.handlers.get('window:online')();
    assert.equal(f.timers.size, 0);
    assert.equal(f.attempts(), 2);
    f.audio.error = null;
    await f.playRadio();
    assert.equal(f.attempts(), 3);
  });
}

test('returning live station stops its automatic retry on playback policy failure', async () => {
  const f = fixture(true);
  f.playResults.push(reject('NetworkError', 2), reject('NotAllowedError'));
  await f.playRadio();
  await f.refreshStationStatus();
  await Promise.resolve();
  assert.equal(f.attempts(), 2);
  assert.equal(f.intent(), false);
  assert.equal(f.timers.size, 0);
});

test('terminal media error event cancels intent and any already scheduled retry', async () => {
  const f = fixture();
  f.playResults.push(reject('NetworkError', 2));
  await f.playRadio();
  assert.equal(f.timers.size, 1);
  f.audio.error = { code: 4 };
  f.handlers.get('audio:error')();
  assert.equal(f.intent(), false);
  assert.equal(f.timers.size, 0);
});

test('transient failure retries, then success leaves no follow-on timer', async () => {
  const f = fixture();
  f.playResults.push(reject('NetworkError', 2), reject('NetworkError', 2));
  await f.playRadio();
  await f.retry();
  assert.equal(f.timers.size, 1);
  await f.retry();
  assert.equal(f.timers.size, 0);
  assert.equal(f.attempts(), 3);
  assert.equal(f.intent(), true);
});

test('a rejection from a canceled retry cannot replace the current UI', async () => {
  const f = fixture();
  let finish;
  const pending = new Promise((_, fail) => { finish = fail; });
  f.playResults.push(reject('NetworkError', 2), () => pending);
  await f.playRadio();
  const retrying = f.retry();
  f.pauseRadio();
  finish(Object.assign(new Error('synthetic error'), { name: 'NotAllowedError' }));
  await retrying;
  assert.equal(f.intent(), false);
  assert.equal(f.timers.size, 0);
  assert.equal(f.message(), 'state');
});
