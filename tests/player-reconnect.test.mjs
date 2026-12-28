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
  assert.match(player, /function setStation\(s\)\{\s*replaceMediaActions\(false\);playbackAttempt\+=1;clearReconnect\(\);wantsPlayback=false/);
  assert.match(player, /function clearStation\(\)\{replaceMediaActions\(false\);playbackAttempt\+=1;clearReconnect\(\);wantsPlayback=false/);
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
  assert.ok(player.includes('function setStation(s){\n    replaceMediaActions(false);playbackAttempt+=1;clearReconnect();wantsPlayback=false;'));
  assert.ok(player.includes('function clearStation(){replaceMediaActions(false);playbackAttempt+=1;clearReconnect();wantsPlayback=false;'));
});

const source = player;
const first = source.indexOf('  function clearReconnect()');
const last = source.indexOf('  function autoAnnouncementsEnabled()', first);
assert.ok(first >= 0 && last > first);
const stateCode = source.slice(source.indexOf('  function playableRadioUrl()'), source.indexOf('  function activeAnnouncement(')) + source.slice(source.indexOf('  function updatePlayerState()'), source.indexOf('  function setStation(s)'));
const langCode = source.slice(source.indexOf('  function applyLang()'), source.indexOf('  async function loadStations()'));
const dictionaryStart = source.indexOf('  const i18n=');
const dictionaryEnd = source.indexOf('  const savedLanguage=', dictionaryStart);
const i18n = vm.runInNewContext(source.slice(dictionaryStart, dictionaryEnd) + '\ni18n;');

function fixture(managed = false, locale = null) {
  const timers = new Map(), timerDelays = new Map(), handlers = new Map(), nodes = new Map();
  const playResults = [];
  let id = 0, attempts = 0, announcementLoads = 0, announcementPlays = 0, catalogFetches = 0, catalogAvailable = true;
  const saved = new Map();
  const focusListeners=new Set();
  const document = { body:{}, activeElement:null, hidden:false, documentElement:{}, querySelectorAll(){return [];},
    addEventListener(name,fn){if(name==='focusin')focusListeners.add(fn);},removeEventListener(name,fn){if(name==='focusin')focusListeners.delete(fn);}};
  document.activeElement=document.body;let focusDuringDisable=null,focusABA=false,catalogRows=null;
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
    if (!nodes.has(name)) {let disabled=false;const node={
      textContent: '', attributes: new Map(), isConnected:true, hidden:false,
      get disabled(){return disabled;},set disabled(value){disabled=value;if(value&&document.activeElement===node){document.activeElement=focusDuringDisable||document.body;
        if(focusDuringDisable)for(const fn of [...focusListeners])fn({target:focusDuringDisable});if(focusABA)document.activeElement=document.body;}},
      focus(){if(!disabled){document.activeElement=node;for(const fn of [...focusListeners])fn({target:node});}},
      classList: { remove(){}, toggle(){} },
      setAttribute(key,value){ this.attributes.set(key,value); }, getAttribute(key){ return this.attributes.get(key)??null; }, querySelector(){ return $('chip-text'); },
      addEventListener(event, fn){ handlers.set(name + ':' + event, fn); },
    };nodes.set(name,node);}
    return nodes.get(name);
  };
  const sandbox = {
    $, i18n, document, storageSet:(key,value)=>saved.set(key,value), refreshAnnouncementLanguage(){}, navigator: { onLine: true }, AbortSignal,
    current: { slug: 'fixture', name: 'Fixture station', company_slug: 'fixture-co', streamUrl: url, is_live: true },
    async fetch(){ catalogFetches++; return catalogAvailable?{ ok: true, async json(){ return { stations: catalogRows??[{...sandbox.current}] }; } }:{ok:false}; },
    window: {
      setTimeout(fn,delay){ timers.set(++id, fn); timerDelays.set(id,delay); return id; },
      clearTimeout(timer){ timers.delete(timer); timerDelays.delete(timer); },
      addEventListener(name, fn){ handlers.set('window:' + name, fn); },
    },
    syncMediaSession(){}, activeAnnouncement(){return null;}, autoAnnouncementsEnabled(){return true;},
    loadAnnouncements(){ announcementLoads++; }, retireManualAnnouncementPage(){}, restoreManualAnnouncementPage(){}, playNextAnnouncement(){ announcementPlays++; }, pauseAnnouncementPlayback(){},
    renderCards(){}, renderCatalogStatus(){}, cancelResponseBody(){}, resetAnnouncementState(){},
  };
  const exposed = vm.runInNewContext(
    "let reconnectTimer=null,reconnectAttempts=0,wantsPlayback=false,playbackAttempt=0," +
    "announcementSessionStartedAt=null,stationRequestInFlight=false,stations=[],playbackFailureKey=null,catalogState='ready',fulfilledRadioAttempt=null,confirmedRadioAttempt=null,pendingRadioAttempt=null,announcementMixBlocked=false," +
    "selected={slug:'fixture',name:'Fixture station',company_slug:'fixture-co',streamUrl:" + JSON.stringify(url) + ",is_live:true};\n" +
    'let lang=' + JSON.stringify(locale) + '; const tx=key=>lang?(i18n[lang][key]??key):key;\n' +
    source.slice(source.indexOf('  function stationLinkHint('), source.indexOf('  const favoriteKey=')) + stateCode + langCode + source.slice(first, last) + "\n({playRadio,pauseRadio,refreshStationStatus,updatePlayerState,intent:()=>wantsPlayback})", sandbox
  );
  return {
    ...exposed, audio, playResults, timers, handlers, document, saved,
    retryDelay:()=>timerDelays.get(timers.keys().next().value), current:()=>sandbox.current, network: sandbox.navigator, catalogFetches:()=>catalogFetches,
    setCatalogAvailable:value=>{catalogAvailable=value;},attempts: () => attempts, message: () => $('playerMessage').textContent,
    chip: () => $('chip-text').textContent,
    control: () => $('playButton'), pendingEffects: () => [announcementLoads, announcementPlays],
    node:$,setCatalogRows:rows=>{catalogRows=rows;},focusOnDisable:(name,aba=false)=>{focusDuringDisable=$(name);focusABA=aba;},focusListenerCount:()=>focusListeners.size,
    async retry(){
      assert.equal(timers.size, 1);
      const [key, run] = timers.entries().next().value;
      timers.delete(key);timerDelays.delete(key);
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

test('reported managed station outage retains cancelable request but never says buffering',async()=>{
 const f=fixture(true);
 await f.playRadio();assert.equal(f.attempts(),1);
 f.current().is_live=false;await f.refreshStationStatus();
 assert.equal(f.audio.src,'');assert.equal(f.audio.paused,true);assert.equal(f.timers.size,0);
 assert.equal(f.intent(),true);assert.equal(f.control().disabled,false);
 assert.equal(f.control().attributes.get('aria-label'),'pause');
 assert.equal(f.message(),'streamWaitingForLive');assert.equal(f.chip(),'streamNotReportedLive');
 f.current().is_live=undefined;await f.refreshStationStatus();
 assert.equal(f.message(),'streamWaitingForAvailability');assert.equal(f.chip(),'streamAvailabilityUnknown');
 assert.equal(f.attempts(),1);assert.equal(f.timers.size,0);
 f.pauseRadio();assert.equal(f.intent(),false);assert.equal(f.control().disabled,true);
 assert.equal(f.message(),'streamAvailabilityUnknown');
 f.current().is_live=true;await f.refreshStationStatus();
 assert.equal(f.attempts(),1);assert.equal(f.message(),'streamReady');
});
test('network restoration while station remains unavailable clears stale device-offline status immediately',async()=>{
 const f=fixture(true);
 await f.playRadio();f.current().is_live=false;await f.refreshStationStatus();
 f.network.onLine=false;f.handlers.get('window:offline')();
 assert.equal(f.message(),'deviceOffline');
 f.network.onLine=true;f.handlers.get('window:online')();
 // Before the asynchronous catalog answer returns, last station evidence
 // still says unavailable and no transport or retry timer is authorized.
 assert.equal(f.message(),'streamWaitingForLive');assert.equal(f.chip(),'streamNotReportedLive');
 assert.equal(f.intent(),true);assert.equal(f.timers.size,0);
 assert.equal(f.attempts(),1);
 await new Promise(setImmediate);
 assert.equal(f.message(),'streamWaitingForLive');
 f.current().is_live=true;await f.refreshStationStatus();await new Promise(setImmediate);
 assert.equal(f.attempts(),2);assert.equal(f.message(),'streamPlaying');
});


test('failed catalog poll changes a waiting last-reported outage to unverified without a media retry',async()=>{
 const f=fixture(true);
 await f.playRadio();f.current().is_live=false;await f.refreshStationStatus();
 f.setCatalogAvailable(false);await f.refreshStationStatus();
 assert.equal(f.message(),'streamWaitingForAvailability');assert.equal(f.chip(),'streamAvailabilityUnknown');
 assert.equal(f.control().disabled,false);assert.equal(f.control().attributes.get('aria-label'),'pause');
 assert.equal(f.audio.src,'');assert.equal(f.attempts(),1);assert.equal(f.timers.size,0);
 f.setCatalogAvailable(true);await f.refreshStationStatus();
 assert.equal(f.message(),'streamWaitingForLive');assert.equal(f.chip(),'streamNotReportedLive');
 f.current().is_live=true;await f.refreshStationStatus();await new Promise(setImmediate);
 assert.equal(f.attempts(),2);assert.equal(f.message(),'streamPlaying');
 f.setCatalogAvailable(false);await f.refreshStationStatus();
 assert.equal(f.message(),'streamPlaying');assert.equal(f.chip(),'streamPlaying');
 assert.equal(f.audio.paused,false);assert.equal(f.attempts(),2);
 f.pauseRadio();assert.equal(f.message(),'streamAvailabilityUnknown');assert.equal(f.chip(),'streamAvailabilityUnknown');
 assert.equal(f.attempts(),2);
});
test('three listener locales explain known and unknown managed wait, cancel, and device offline separately',async()=>{
 const f=fixture(true,'en');await f.playRadio();
 f.current().is_live=false;await f.refreshStationStatus();
 const change=f.handlers.get('languageSelect:change');
 for(const lang of ['en','ru','tg']){
  change({target:{value:lang}});
  assert.ok(i18n[lang].streamWaitingForLive);assert.ok(i18n[lang].streamWaitingForAvailability);assert.ok(i18n[lang].streamAvailabilityUnknown);
  assert.equal(f.message(),i18n[lang].streamWaitingForLive);assert.equal(f.chip(),i18n[lang].streamNotReportedLive);
  assert.equal(f.control().attributes.get('aria-label'),i18n[lang].pause);assert.equal(f.control().disabled,false);
 }
 f.current().is_live=null;await f.refreshStationStatus();
 for(const lang of ['en','ru','tg']){
  change({target:{value:lang}});assert.equal(f.message(),i18n[lang].streamWaitingForAvailability);
  assert.equal(f.chip(),i18n[lang].streamAvailabilityUnknown);assert.equal(f.control().attributes.get('aria-label'),i18n[lang].pause);
 }
 f.network.onLine=false;f.handlers.get('window:offline')();
 assert.equal(f.message(),i18n.tg.deviceOffline);assert.equal(f.chip(),i18n.tg.streamAvailabilityUnknown);
 f.pauseRadio();assert.equal(f.message(),i18n.tg.streamAvailabilityUnknown);assert.equal(f.control().disabled,true);
 assert.equal(f.audio.src,'');assert.equal(f.attempts(),1);assert.equal(f.timers.size,0);
});

test('terminal browser policy reason survives a managed catalog outage without new attempts',async()=>{
 const f=fixture(true,'en');f.playResults.push(reject('NotAllowedError'));await f.playRadio();
 assert.equal(f.intent(),false);assert.equal(f.message(),i18n.en.playbackBlocked);
 f.setCatalogAvailable(false);await f.refreshStationStatus();
 assert.equal(f.message(),i18n.en.playbackBlocked);assert.equal(f.chip(),i18n.en.streamAvailabilityUnknown);
 assert.equal(f.attempts(),1);assert.equal(f.timers.size,0);assert.equal(f.audio.src,'');
 f.setCatalogAvailable(true);await f.refreshStationStatus();
 assert.equal(f.message(),i18n.en.playbackBlocked);assert.equal(f.chip(),i18n.en.streamReady);
 assert.equal(f.attempts(),1);
});


function delayIn(f,lower,upper){
  const delay=f.retryDelay();
  assert.ok(delay>=lower&&delay<upper,`retry delay ${delay} not in [${lower},${upper})`);
}
for(const ordering of ['event-before-fulfilment','fulfilment-before-event']){
  test('confirmed reconnect starts a fresh backoff after '+ordering,async()=>{
    const f=fixture();
    f.playResults.push(reject('NetworkError',2),reject('NetworkError',2),reject('NetworkError',2));
    await f.playRadio();delayIn(f,500,1000);
    await f.retry();delayIn(f,1000,2000);
    await f.retry();delayIn(f,2000,4000);
    f.playResults.push(async audio=>{
      audio.paused=false;
      audio.readyState=ordering==='event-before-fulfilment'?4:2;
      if(ordering==='event-before-fulfilment'){
        f.handlers.get('audio:playing')();
        assert.notEqual(f.message(),'streamPlaying');
      }
    });
    await f.retry();
    if(ordering==='fulfilment-before-event'){
      assert.notEqual(f.message(),'streamPlaying');
      f.audio.readyState=4;f.handlers.get('audio:playing')();
    }
    assert.equal(f.message(),'streamPlaying');assert.equal(f.attempts(),4);assert.equal(f.timers.size,0);
    f.audio.error={code:2};f.handlers.get('audio:error')();
    assert.equal(f.attempts(),4);assert.equal(f.intent(),true);assert.equal(f.timers.size,1);
    delayIn(f,500,1000);
  });
}
test('pre-fulfilment playing signal followed by failure does not reset retry backoff',async()=>{
  const f=fixture();
  f.playResults.push(reject('NetworkError',2),async audio=>{
    audio.paused=false;audio.readyState=4;
    f.handlers.get('audio:playing')();
    assert.notEqual(f.message(),'streamPlaying');
    throw Object.assign(new Error('synthetic late failure'),{name:'NetworkError'});
  });
  await f.playRadio();delayIn(f,500,1000);
  await f.retry();assert.equal(f.timers.size,1);delayIn(f,1000,2000);
});
test('superseded successful promise cannot reset the current retry backoff',async()=>{
  const f=fixture();let resolveOld;
  f.playResults.push(reject('NetworkError',2),audio=>new Promise(resolve=>{resolveOld=()=>{audio.paused=false;audio.readyState=4;resolve();};}));
  await f.playRadio();
  const pending=f.retry();assert.equal(f.attempts(),2);
  f.audio.error={code:2};f.handlers.get('audio:error')();
  delayIn(f,1000,2000);
  f.playResults.push(reject('NetworkError',2));await f.retry();delayIn(f,2000,4000);
  resolveOld();await pending;
  assert.equal(f.timers.size,1);delayIn(f,2000,4000);
  f.playResults.push(reject('NetworkError',2));await f.retry();delayIn(f,4000,8000);
  f.pauseRadio();assert.equal(f.timers.size,0);assert.equal(f.intent(),false);
});


test('online event does not restart an exact confirmed ordinary radio attempt',async()=>{
  const f=fixture();await f.playRadio();
  assert.equal(f.message(),'streamPlaying');assert.equal(f.attempts(),1);
  const source=f.audio.src,fetches=f.catalogFetches(),[loads,plays]=f.pendingEffects();
  f.handlers.get('window:online')();
  assert.equal(f.timers.size,0);
  assert.equal(f.message(),'streamPlaying');assert.equal(f.audio.src,source);
  assert.equal(f.audio.paused,false);assert.equal(f.attempts(),1);
  assert.equal(f.catalogFetches(),fetches+1);
  assert.deepEqual(f.pendingEffects(),[loads+1,plays+1]);
  f.pauseRadio();assert.equal(f.intent(),false);
  f.handlers.get('window:online')();
  assert.equal(f.timers.size,0);assert.equal(f.attempts(),1);
});
test('online event cannot reset an already scheduled retry backoff',async()=>{
  const f=fixture();f.playResults.push(reject('NetworkError',2),reject('NetworkError',2),reject('NetworkError',2));
  await f.playRadio();delayIn(f,500,1000);
  await f.retry();delayIn(f,1000,2000);
  const [pending]=f.timers.keys(),delay=f.retryDelay();
  f.handlers.get('window:online')();
  assert.equal(f.timers.size,1);assert.equal(f.timers.keys().next().value,pending);assert.equal(f.retryDelay(),delay);
  await f.retry();delayIn(f,2000,4000);
  f.pauseRadio();assert.equal(f.timers.size,0);
});
test('observed offline then online still retries detached intent once; explicit Pause cancels',async()=>{
  const f=fixture();await f.playRadio();assert.equal(f.message(),'streamPlaying');
  f.network.onLine=false;f.handlers.get('window:offline')();
  assert.equal(f.audio.src,'');assert.equal(f.intent(),true);assert.equal(f.message(),'deviceOffline');
  f.network.onLine=true;f.handlers.get('window:online')();
  assert.equal(f.timers.size,1);delayIn(f,500,1000);
  const [pending]=f.timers.keys();
  f.handlers.get('window:online')();assert.equal(f.timers.keys().next().value,pending);
  await f.retry();assert.equal(f.message(),'streamPlaying');assert.equal(f.attempts(),2);
  f.network.onLine=false;f.handlers.get('window:offline')();
  f.pauseRadio();f.network.onLine=true;f.handlers.get('window:online')();
  assert.equal(f.timers.size,0);assert.equal(f.intent(),false);assert.equal(f.attempts(),2);
});


function pendingPlay(){
  let finish;
  return {run:audio=>new Promise(resolve=>{finish=(confirm=true)=>{if(confirm){audio.paused=false;audio.readyState=4;}resolve();};}),finish(confirm=true){assert.equal(typeof finish,'function');finish(confirm);}};
}
test('duplicate online cannot restart the unresolved exact initial play attempt',async()=>{
  const f=fixture(),original=pendingPlay();f.playResults.push(original.run);
  const first=f.playRadio();assert.equal(f.attempts(),1);assert.equal(f.intent(),true);
  const source=f.audio.src;
  f.handlers.get('window:online')();f.handlers.get('window:online')();
  assert.equal(f.timers.size,0);assert.equal(f.attempts(),1);assert.equal(f.audio.src,source);
  assert.equal(f.message(),'streamBuffering');
  original.finish();await first;
  assert.equal(f.message(),'streamPlaying');assert.equal(f.timers.size,0);
});
test('duplicate online cannot restart unresolved exact automatic retry attempt',async()=>{
  const f=fixture(),retry=pendingPlay();f.playResults.push(reject('NetworkError',2),retry.run);
  await f.playRadio();assert.equal(f.timers.size,1);
  const waiting=f.retry();assert.equal(f.attempts(),2);
  f.handlers.get('window:online')();
  assert.equal(f.timers.size,0);assert.equal(f.attempts(),2);
  retry.finish();await waiting;assert.equal(f.message(),'streamPlaying');
});
test('observed offline invalidates pending old attempt and allows one new retry; old settlement cannot release new pending',async()=>{
  const f=fixture(),old=pendingPlay(),replacement=pendingPlay();f.playResults.push(old.run,replacement.run);
  const initial=f.playRadio();f.network.onLine=false;f.handlers.get('window:offline')();
  assert.equal(f.audio.src,'');assert.equal(f.intent(),true);assert.equal(f.message(),'deviceOffline');
  f.network.onLine=true;f.handlers.get('window:online')();
  assert.equal(f.timers.size,1);delayIn(f,500,1000);
  const recovering=f.retry();assert.equal(f.attempts(),2);assert.equal(f.timers.size,0);
  old.finish(false);await initial;
  f.handlers.get('window:online')();
  assert.equal(f.timers.size,0);assert.equal(f.attempts(),2);
  replacement.finish();await recovering;assert.equal(f.message(),'streamPlaying');
});
test('explicit Pause during unresolved offline recovery keeps later online and old settlement inert',async()=>{
  const f=fixture(),old=pendingPlay(),replacement=pendingPlay();f.playResults.push(old.run,replacement.run);
  const initial=f.playRadio();f.network.onLine=false;f.handlers.get('window:offline')();
  f.network.onLine=true;f.handlers.get('window:online')();
  const recovering=f.retry();f.pauseRadio();assert.equal(f.intent(),false);
  f.handlers.get('window:online')();old.finish(false);await initial;replacement.finish(false);await recovering;
  assert.equal(f.timers.size,0);assert.equal(f.attempts(),2);assert.equal(f.audio.src,'');
});


test('rejected pending Play retains baseline retry progression after duplicate online',async()=>{
  const f=fixture();let rejectInitial,rejectRetry;
  f.playResults.push(()=>new Promise((resolve,reject)=>{rejectInitial=reject;}),()=>new Promise((resolve,reject)=>{rejectRetry=reject;}));
  const first=f.playRadio();f.handlers.get('window:online')();assert.equal(f.timers.size,0);
  rejectInitial(Object.assign(new Error('synthetic initial rejection'),{name:'NetworkError'}));await first;
  assert.equal(f.timers.size,1);delayIn(f,500,1000);
  const next=f.retry();f.handlers.get('window:online')();assert.equal(f.timers.size,0);
  rejectRetry(Object.assign(new Error('synthetic retry rejection'),{name:'NetworkError'}));await next;
  assert.equal(f.timers.size,1);delayIn(f,1000,2000);assert.equal(f.attempts(),2);
  f.pauseRadio();assert.equal(f.timers.size,0);
});


test('a local network media error reports interrupted playback, not a station outage, in every language', async()=>{
  for(const managed of [false,true])for(const [locale,expected] of [
    ['en','PLAYBACK INTERRUPTED'],['ru','ВОСПРОИЗВЕДЕНИЕ ПРЕРВАНО'],['tg','ПАХШ ҚАТЪ ШУД']
  ]){
    const f=fixture(managed,locale);
    await f.playRadio();
    assert.equal(f.chip(),i18n[locale].streamPlaying);
    assert.equal(f.attempts(),1);
    f.audio.error={code:2};
    f.handlers.get('audio:error')();
    assert.equal(f.message(),i18n[locale].streamReconnecting);
    assert.equal(f.chip(),expected,locale+' '+(managed?'managed':'external'));
    assert.equal(f.intent(),true);
    assert.equal(f.timers.size,1);
    assert.equal(f.control().disabled,false);
    assert.equal(f.control().attributes.get('aria-label'),i18n[locale].pause);
    await f.retry();
    assert.equal(f.chip(),i18n[locale].streamPlaying);
    assert.equal(f.message(),i18n[locale].streamPlaying);
    assert.equal(f.attempts(),2);
    assert.equal(f.timers.size,0);
    f.pauseRadio();
    assert.equal(f.intent(),false);
  }
});


test('polling retirement of the focused idle Play control returns to visible station search without playback',async()=>{
 for(const retiring of ['unavailable','removed']){
  const f=fixture(true,'en');f.updatePlayerState();assert.equal(f.control().disabled,false);f.control().focus();
  if(retiring==='unavailable')f.current().is_live=false;else f.setCatalogRows([]);
  await f.refreshStationStatus();
  assert.equal(f.control().disabled,true,retiring);
  assert.equal(f.document.activeElement,f.node('stationSearch'),retiring);
  assert.equal(f.attempts(),0);assert.equal(f.audio.src,'');assert.equal(f.timers.size,0);
 }
});
test('Play retirement never steals unrelated or intervening focus or hidden/retired page focus',async()=>{
 for(const scenario of ['outside','during-disable','during-disable-aba','hidden','retired','missing-search']){
  const f=fixture(true,'en');f.updatePlayerState();
  if(scenario==='outside')f.node('languageSelect').focus();else f.control().focus();
  if(scenario==='during-disable'||scenario==='during-disable-aba')f.focusOnDisable('languageSelect',scenario==='during-disable-aba');
  if(scenario==='hidden')f.document.hidden=true;
  if(scenario==='retired')f.handlers.get('window:pagehide')();
  if(scenario==='missing-search')f.node('stationFilters').hidden=true;
  f.current().is_live=false;await f.refreshStationStatus();
  assert.equal(f.control().disabled,true,scenario);
  assert.equal(f.document.activeElement,['outside','during-disable'].includes(scenario)?f.node('languageSelect'):f.document.body,scenario);
  assert.equal(f.attempts(),0);assert.equal(f.audio.src,'');assert.equal(f.focusListenerCount(),0,scenario);
 }
 const active=fixture(true,'en');await active.playRadio();active.control().focus();active.current().is_live=false;
 await active.refreshStationStatus();assert.equal(active.control().disabled,false);assert.equal(active.document.activeElement,active.control());assert.equal(active.intent(),true);assert.equal(active.control().attributes.get('aria-label'),i18n.en.pause);active.pauseRadio();
});


test('decoder failures report current decoding evidence in each language without changing retry behavior',async()=>{
  const cases=[
    ['en','Audio decoding failed.','Audio decoding failed. Retrying automatically…'],
    ['ru','Не удалось декодировать звук.','Ошибка декодирования звука. Повторная попытка…'],
    ['tg','Рамзкушоии садо ноком шуд.','Рамзкушоии садо ноком шуд. Аз нав кӯшиш карда истодааст…']
  ];
  for(const managed of [false,true])for(let i=0;i<cases.length;i++){
    const [locale,failed,retrying]=cases[i], [next,,nextRetry]=cases[(i+1)%cases.length];
    const f=fixture(managed,locale);
    await f.playRadio();
    f.audio.error={code:3};
    f.updatePlayerState();
    assert.equal(f.message(),failed);assert.equal(f.timers.size,0);
    f.handlers.get('audio:error')();
    assert.equal(f.message(),retrying);assert.equal(f.chip(),i18n[locale].streamPlaybackInterrupted);
    assert.equal(f.intent(),true);assert.equal(f.attempts(),1);assert.equal(f.timers.size,1);
    f.handlers.get('languageSelect:change')({target:{value:next}});
    assert.equal(f.message(),nextRetry);assert.equal(f.timers.size,1);assert.equal(f.attempts(),1);
    f.audio.error=null;
    f.handlers.get('languageSelect:change')({target:{value:locale}});
    assert.equal(f.message(),i18n[locale].streamReconnecting);
    assert.equal(f.timers.size,1);assert.equal(f.attempts(),1);
    await f.retry();
    assert.equal(f.message(),i18n[locale].streamPlaying);assert.equal(f.chip(),i18n[locale].streamPlaying);
    assert.equal(f.timers.size,0);assert.equal(f.attempts(),2);assert.equal(f.intent(),true);
    f.pauseRadio();assert.equal(f.intent(),false);assert.equal(f.timers.size,0);
  }
});

test('decoder play rejection remains retryable and explicit Pause clears the current error evidence',async()=>{
  const f=fixture(false,'en');
  f.playResults.push(reject('UnknownError',3));
  await f.playRadio();
  assert.equal(f.message(),'Audio decoding failed. Retrying automatically…');
  assert.equal(f.intent(),true);assert.equal(f.timers.size,1);assert.equal(f.attempts(),1);
  f.pauseRadio();
  assert.equal(f.audio.error,null);assert.equal(f.audio.src,'');assert.equal(f.timers.size,0);
  assert.equal(f.intent(),false);assert.equal(f.message(),i18n.en.streamConfigured);
});
