import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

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

test('managed streams resume after the station returns online when the listener requested playback', async () => {
  const f=fixture(true);
  await f.playRadio();
  assert.equal(f.attempts(),1);
  f.current().is_live=false;
  await f.refreshStationStatus();
  assert.equal(f.audio.src,'');
  assert.equal(f.intent(),true);
  f.current().is_live=true;
  await f.refreshStationStatus();
  await new Promise(setImmediate);
  assert.equal(f.attempts(),2);
  assert.equal(f.intent(),true);
  assert.equal(f.audio.paused,false);
});

test('listener can cancel automatic reconnect while a managed station is offline', () => {
  assert.match(player, /ready=external\|\|managedLive\|\|wantsPlayback/);
  assert.match(player, /if\(wantsPlayback\)pauseRadio\(\);\s*else void playRadio\(\)/);
  assert.match(player, /wantsPlayback\?tx\('pause'\):tx\('play'\)/);
});

test('player pauses retry timers while offline and resumes reconnecting when network returns', async () => {
  const f=fixture();
  f.playResults.push(reject('NetworkError',2));
  await f.playRadio();
  assert.equal(f.timers.size,1);
  f.network.onLine=false;
  f.handlers.get('window:offline')();
  assert.equal(f.timers.size,0);
  assert.equal(f.audio.src,'');
  assert.equal(f.message(),'deviceOffline');
  f.network.onLine=true;
  const [loads,plays]=f.pendingEffects();
  const fetches=f.catalogFetches();
  f.handlers.get('window:online')();
  assert.equal(f.timers.size,1);
  assert.equal(f.catalogFetches(),fetches+1);
  assert.deepEqual(f.pendingEffects(),[loads+1,plays+1]);
  await f.retry();
  assert.equal(f.attempts(),2);
  assert.equal(f.audio.paused,false);
});

test('listener reconnect backoff adds equal jitter to avoid synchronized retry bursts', () => {
  assert.match(player, /const baseDelay=Math\.min\(60000,1000\*2\*\*Math\.min\(reconnectAttempts,6\)\)/);
  assert.match(player, /const delay=Math\.floor\(baseDelay\*\(0\.5\+Math\.random\(\)\*0\.5\)\)/);
});

test('rejected play requests release the pending playback intent when the browser blocks playback', () => {
  assert.ok(player.includes('wantsPlayback=false,playbackAttempt=0'));
  assert.ok(player.includes('const attempt=++playbackAttempt'));
  assert.ok(player.includes('if(attempt!==playbackAttempt)return'));
  assert.ok(player.includes("error?.name==='NotAllowedError'"));
  assert.ok(player.includes('if(!retryable){playbackAttempt+=1;wantsPlayback=false;clearReconnect();detachRadio();}'));
  assert.ok(player.includes('if(retryable)scheduleReconnect()'));
});

test('late play promise results are ignored after pause, station change or station removal', () => {
  assert.ok(player.includes('function pauseRadio(){\n    playbackAttempt+=1;wantsPlayback=false;clearReconnect();'));
  assert.ok(player.includes('function setStation(s){\n    playbackAttempt+=1;clearReconnect();wantsPlayback=false;'));
  assert.ok(player.includes('function clearStation(){playbackAttempt+=1;clearReconnect();wantsPlayback=false;'));
});

const source = player;
const first = source.indexOf('  function clearReconnect()');
const last = source.indexOf('  function autoAnnouncementsEnabled()', first);
assert.ok(first >= 0 && last > first);
const stateCode = source.slice(source.indexOf('  function playableRadioUrl()'), source.indexOf('  function activeAnnouncement()')) + source.slice(source.indexOf('  function updatePlayerState()'), source.indexOf('  function setStation(s)'));
const langCode = source.slice(source.indexOf('  function applyLang()'), source.indexOf('  function clearStation()'));
const dictionaryStart = source.indexOf('  const i18n=');
const dictionaryEnd = source.indexOf('  const savedLanguage=', dictionaryStart);
const i18n = vm.runInNewContext(source.slice(dictionaryStart, dictionaryEnd) + '\ni18n;');

function fixture(managed = false, locale = null) {
  const timers = new Map(), handlers = new Map(), nodes = new Map();
  const playResults = [];
  let id = 0, attempts = 0, announcementLoads = 0, announcementPlays = 0, catalogFetches = 0;
  const saved = new Map();
  const document = { documentElement:{}, querySelectorAll(){return [];} };
  const url = managed ? '/stream/fixture' : 'https://radio.invalid/test';
  const audio = {
    src: '', paused: true, error: null, readyState: 0, ended: false,
    removeAttribute(name){ if(name==='src') this.src=''; },
    load(){ this.error = null; this.readyState=0; },
    pause(){ this.paused = true; },
    async play(){
      attempts++;
      const result = playResults.shift();
      if (result) { await result(this); return; }
      this.paused = false; this.readyState=4;
    },
    addEventListener(name, fn){ handlers.set('audio:' + name, fn); },
  };
  const $ = name => {
    if (name === 'radioAudio') return audio;
    if (!nodes.has(name)) nodes.set(name, {
      textContent: '', attributes: new Map(),
      classList: { remove(){}, toggle(){} },
      setAttribute(key,value){ this.attributes.set(key,value); }, querySelector(){ return $('chip-text'); },
      addEventListener(event, fn){ handlers.set(name + ':' + event, fn); },
    });
    return nodes.get(name);
  };
  const sandbox = {
    $, i18n, document, storageSet:(key,value)=>saved.set(key,value), refreshAnnouncementLanguage(){}, navigator: { onLine: true }, AbortSignal,
    current: { slug: 'fixture', streamUrl: url, is_live: true },
    async fetch(){ catalogFetches++; return { ok: true, async json(){ return { stations: [{...sandbox.current}] }; } }; },
    window: {
      setTimeout(fn){ timers.set(++id, fn); return id; },
      clearTimeout(timer){ timers.delete(timer); },
      addEventListener(name, fn){ handlers.set('window:' + name, fn); },
    },
    syncMediaSession(){}, activeAnnouncement(){return null;}, autoAnnouncementsEnabled(){return true;},
    loadAnnouncements(){ announcementLoads++; }, playNextAnnouncement(){ announcementPlays++; }, pauseAnnouncementPlayback(){},
    renderCards(){}, renderCatalogStatus(){}, cancelResponseBody(){},
  };
  const exposed = vm.runInNewContext(
    "let reconnectTimer=null,reconnectAttempts=0,wantsPlayback=false,playbackAttempt=0," +
    "announcementSessionStartedAt=null,stationRequestInFlight=false,stations=[],playbackFailureKey=null,catalogState='ready',fulfilledRadioAttempt=null,confirmedRadioAttempt=null,announcementMixBlocked=false," +
    "selected={slug:'fixture',streamUrl:" + JSON.stringify(url) + ",is_live:true};\n" +
    'let lang=' + JSON.stringify(locale) + '; const tx=key=>lang?(i18n[lang][key]??key):key;\n' +
    source.slice(source.indexOf('  function stationLinkHint('), source.indexOf('  const favoriteKey=')) + stateCode + langCode + source.slice(first, last) + "\n({playRadio,pauseRadio,refreshStationStatus,updatePlayerState,intent:()=>wantsPlayback})", sandbox
  );
  return {
    ...exposed, audio, playResults, timers, handlers, document, saved, current:()=>sandbox.current, network: sandbox.navigator, catalogFetches:()=>catalogFetches,
    attempts: () => attempts, message: () => $('playerMessage').textContent,
    chip: () => $('chip-text').textContent,
    control: () => $('playButton'), pendingEffects: () => [announcementLoads, announcementPlays],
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
    assert.equal(f.message(), name === 'NotAllowedError' ? 'playbackBlocked' : 'playbackUnsupported');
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
  f.current().is_live=false;
  await f.refreshStationStatus();
  f.current().is_live=true;
  await f.refreshStationStatus();
  await new Promise(setImmediate);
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
  assert.equal(f.message(), 'streamConfigured');
});

for (const [lang, blockedPhrase, unsupportedPhrase, networkPhrase] of [
  ['en', 'Press Play', 'Choose another station', 'Reconnecting automatically'],
  ['ru', 'Снова нажмите', 'Выберите другую станцию', 'Повторное подключение'],
  ['tg', 'Тугмаи «Пахш»', 'Радиои дигар', 'Аз нав пайваст'],
]) {
  test(lang + ' differentiates browser policy, audio format and transient connection issues', async () => {
    const f = fixture(false, lang);
    f.playResults.push(reject('NetworkError', 2), reject('NotAllowedError'), reject('NotSupportedError', 4));
    await f.playRadio();
    assert.ok(f.message().includes(networkPhrase));
    f.updatePlayerState();
    assert.ok(f.message().includes(networkPhrase));
    await f.retry();
    assert.ok(f.message().includes(blockedPhrase));
    assert.equal(f.chip(), i18n[lang].streamConfigured);
    await f.playRadio();
    assert.ok(f.message().includes(unsupportedPhrase));
    f.updatePlayerState();
    assert.ok(f.message().includes(unsupportedPhrase));
    assert.equal(f.chip(), i18n[lang].streamConfigured);
    assert.equal(f.timers.size, 0);
  });
}

test('Play immediately exposes Pause while audio is pending; second click cancels late success', async () => {
  const f = fixture(false, 'en');
  f.updatePlayerState();
  const click = f.handlers.get('playButton:click');
  let finish;
  const deferred = new Promise(resolve => { finish = resolve; });
  f.playResults.push(() => deferred);

  assert.equal(f.control().attributes.get('aria-label'), i18n.en.play);
  click();
  assert.equal(f.attempts(), 1);
  assert.equal(f.intent(), true);
  assert.equal(f.audio.paused, true);
  assert.equal(f.control().textContent, 'Ⅱ');
  assert.equal(f.control().attributes.get('aria-label'), i18n.en.pause);
  assert.equal(f.control().attributes.has('aria-pressed'), false); // The action label changes.

  click();
  assert.equal(f.attempts(), 1);
  assert.equal(f.intent(), false);
  assert.equal(f.control().textContent, '▶');
  assert.equal(f.control().attributes.get('aria-label'), i18n.en.play);
  finish();
  await new Promise(setImmediate);
  assert.deepEqual(f.pendingEffects(), [0, 0]);
  assert.equal(f.audio.paused, true);
  assert.equal(f.control().attributes.get('aria-label'), i18n.en.play);
  assert.equal(f.timers.size, 0);

  click();
  await new Promise(setImmediate);
  assert.equal(f.attempts(), 2);
  assert.equal(f.audio.paused, false);
  assert.equal(f.control().attributes.get('aria-label'), i18n.en.pause);
  assert.deepEqual(f.pendingEffects(), [1, 1]);
});


test('changing listener language preserves a terminal error without retrying or starting radio', async () => {
  const f = fixture(false, 'en');
  f.playResults.push(reject('NetworkError', 2), reject('NotAllowedError'));
  await f.playRadio();
  await f.retry();
  assert.equal(f.message(),i18n.en.playbackBlocked);
  assert.equal(f.attempts(),2);
  const change=f.handlers.get('languageSelect:change');
  for(const lang of ['tg','ru','en']){
    const [loads,plays]=f.pendingEffects();
    change({target:{value:lang}});
    assert.equal(f.message(),i18n[lang].playbackBlocked);
    assert.equal(f.control().attributes.get('aria-label'),i18n[lang].play);
    assert.equal(f.chip(),i18n[lang].streamConfigured);
    assert.equal(f.document.documentElement.lang,lang);
    assert.equal(f.saved.get('wayline-language'),lang);
    assert.equal(f.attempts(),2);
    assert.equal(f.intent(),false);
    assert.equal(f.timers.size,0);
    assert.deepEqual(f.pendingEffects(),[loads+1,plays]);
  }
});
