import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { selectAnnouncementCandidates } from '../apps/web/js/announcement-playout.js';

const source = readFileSync(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
function slice(start, stop) {
  const from=source.indexOf(start), to=source.indexOf(stop,from);
  assert.ok(from>=0&&to>from);
  return source.slice(from,to);
}

function start(store, { denied = false, feed = null, volume = 0.75, muted = false, rejection = false, pending = null, pendingUnpaused = false, lang = "en" } = {}) {
  const listeners = new Map();
  const counters = { radio:0, announcement:0 }, playedUrls=[];
  const radioAudio = { src:'', paused:true, error:null, volume, muted, readyState:0, ended:false,
    removeAttribute(name){if(name==='src') this.src='';}, load(){this.error=null;this.readyState=0;},
    async play(){ counters.radio++; this.paused=false; this.readyState=4; }, pause(){ this.paused=true; } };
  const announcementAudio = { paused:true, ended:false, error:null, currentTime:0,
    async play(){ counters.announcement++; playedUrls.push(this.src); if(rejection)throw new Error("synthetic audio failure"); if(pendingUnpaused)this.paused=false; if(pending)await pending(); this.paused=false; }, pause(){ this.paused=true; }, load(){}, removeAttribute(){this.src="";} };
  const checkbox = { addEventListener(name,fn){ listeners.set(name,fn); } };
  const chip = {};
  const nodes = { playButton:{setAttribute(){}}, liveChip:{classList:{toggle(){}},querySelector(){return chip;}}, radioAudio, announcementAudio, announcementAutoPlay:checkbox, playerMessage:{}, messageList:{}, publicAnnouncements:{classList:{add(){},remove(){}}} };
  const ctx = {
    $: id=>nodes[id], navigator:{onLine:true,mediaSession:{}}, tx:key=>key, MediaMetadata:class { constructor(data){ Object.assign(this,data); } },
    localStorage:{
      getItem:key=>store.get(key)??null,
      setItem(key,value){ if(denied)throw new Error('synthetic storage unavailable'); store.set(key,value); },
    },
    clearReconnect(){}, loadAnnouncements(){},
    window:{setTimeout:()=>1,clearTimeout(){}}, announcementRetryDelayMs:()=>1000,
    Set, AbortSignal, selectAnnouncementCandidates, escape:value=>String(value??''),
    async fetch(path){
      assert.match(path, /company_slug=fixture-company/);
      return {ok:true,async json(){ return { announcements:feed.items }; }};
    },
    handlePlaybackFailure(error){ throw error; },
  };
  const setup = [
    slice('  const storageGet=', '  // Fail closed if the previous network-first service worker'),
    'let wantsPlayback=false,playbackAttempt=0,playbackFailureKey=null,reconnectTimer=null,reconnectAttempts=0,announcementSessionStartedAt=null,fulfilledRadioAttempt=null,confirmedRadioAttempt=null;',
    'let selected={slug:"fixture",name:"Fixture Radio",streamUrl:"https://radio.invalid/stream",company_slug:"fixture-company"},lang='+JSON.stringify(lang)+',currentAnnouncement=null,announcementQueue='+
      (feed ? '[]' : '[{id:"fixture-message",title_en:"Fixture announcement",title_tg:"Эълони намунавӣ",retryAt:0}]') + ',announcementPlaybackAttempt=0,announcementRetryTimer=null,radioVolumeBeforeAnnouncement='+source.match(/radioVolumeBeforeAnnouncement=(null|1);/)[1]+';',
    'let stationHint=null,announcementRequestSequence=0,announcementQueuedIds=new Set(),announcementPlayedIds=new Set();',
    slice('  async function cancelResponseBody(', '  function setStation(s)'),
    slice('  async function playRadio()', "  if('mediaSession' in navigator)"),
    slice('  function autoAnnouncementsEnabled()', '  function resetAnnouncementState()'),
    slice('  function retryAnnouncement(item)', '  function completeAnnouncement()'),
    slice('  function completeAnnouncement()', '  async function loadAnnouncements('),
    feed ? slice('  async function loadAnnouncements()', "  $('announcementAudio').addEventListener('ended'") : '',
    slice("  const announcementAutoPlay=$('announcementAutoPlay');", "  if('serviceWorker'in navigator)"),
    '({playRadio,playNextAnnouncement,pauseRadio,loadAnnouncements,completeAnnouncement,updatePlayerState,retryCurrent:()=>retryAnnouncement(currentAnnouncement)})',
  ].join('\n');
  const controls = vm.runInNewContext(setup,ctx);
  return { ...controls, checkbox, counters, radioAudio, announcementAudio, playedUrls,
    view:()=>({message:nodes.playerMessage.textContent, title:ctx.navigator.mediaSession.metadata?.title, state:ctx.navigator.mediaSession.playbackState}),
    change(checked){ checkbox.checked=checked; listeners.get('change')(); },
  };
}

test('an announcement opt-out survives a fresh player without autoplaying the radio', async () => {
  const store = new Map(), first = start(store);
  assert.equal(first.checkbox.checked,true);
  first.change(false);
  assert.equal(store.get('wayline-announcement-autoplay'),'false');

  const reopened = start(store);
  assert.equal(reopened.checkbox.checked,false);
  await reopened.playNextAnnouncement();
  assert.deepEqual(reopened.counters,{radio:0,announcement:0});
  await reopened.playRadio();
  assert.deepEqual(reopened.counters,{radio:1,announcement:0});
  assert.equal(reopened.radioAudio.paused,false);
  assert.equal(reopened.radioAudio.volume,0.75);
  reopened.change(true);
  await new Promise(setImmediate);
  assert.deepEqual(reopened.counters,{radio:1,announcement:1});
  assert.equal(store.get('wayline-announcement-autoplay'),'true');
});

test('denied storage writes do not prevent an in-session opt-out or manual listening', async () => {
  const store = new Map(), f = start(store,{denied:true});
  f.change(false);
  assert.equal(store.has('wayline-announcement-autoplay'),false);
  assert.equal(f.checkbox.checked,false);
  await f.playRadio();
  assert.deepEqual(f.counters,{radio:1,announcement:0});
  f.pauseRadio();
  assert.equal(f.radioAudio.paused,true);
  assert.equal(f.announcementAudio.paused,true);
});

test('duplicate feed IDs play once across enqueue, refresh, and completion while opt-out still applies', async () => {
  const item=(id,priority=0)=>({id,priority,created_at:new Date().toISOString(),audio_languages:['en']});
  const feed={items:[item('same',1),item('same',5),item('next')]};
  const f=start(new Map(),{feed});
  const settle=()=>new Promise(setImmediate);
  const finish=async()=>{ f.announcementAudio.pause(); f.completeAnnouncement(); await settle(); };
  await f.playRadio();
  await settle();
  await f.loadAnnouncements(); // Refresh while the first item is still queued/playing.
  await finish(); await finish();
  await f.loadAnnouncements(); // Repeated IDs are now marked played.
  await settle();
  assert.deepEqual(f.playedUrls,[
    '/api/v1/public/announcements/same/audio/en',
    '/api/v1/public/announcements/next/audio/en',
  ]);
  f.change(false);
  feed.items.push(item('late'));
  await f.loadAnnouncements(); await settle();
  assert.equal(f.playedUrls.length,2);
  assert.equal(f.counters.radio,1);
});

test('opting out or pausing before any announcement leaves the listener volume alone', async () => {
  const f=start(new Map(),{volume:0.43,muted:true});
  f.change(false);
  assert.equal(f.radioAudio.volume,0.43);
  await f.playRadio();
  f.pauseRadio();
  assert.equal(f.radioAudio.volume,0.43);
  assert.equal(f.radioAudio.muted,true);
});

test('completion restores volume once and a later opt out leaves new volume alone', async () => {
  const f=start(new Map(),{volume:0.61,muted:true});
  await f.playRadio();
  await new Promise(setImmediate);
  assert.equal(f.radioAudio.volume,0.22);
  f.announcementAudio.pause();
  f.completeAnnouncement();
  assert.equal(f.radioAudio.volume,0.61);
  assert.equal(f.radioAudio.muted,true);
  f.radioAudio.volume=0.34;
  f.change(false);
  assert.equal(f.radioAudio.volume,0.34);
});

test('announcement Play rejection restores the prior volume even when it is zero', async () => {
  for(const volume of [0.68,0]){
    const f=start(new Map(),{volume,muted:true,rejection:true});
    await f.playRadio();
    await new Promise(setImmediate);
    assert.equal(f.counters.announcement,1);
    assert.equal(f.radioAudio.volume,volume);
    assert.equal(f.radioAudio.muted,true);
  }
});

test('late announcement Play completion cannot pop a resumed volume duck', async () => {
  const pending=[];
  const f=start(new Map(),{volume:0.62,pending:()=>new Promise(r=>pending.push(r))});
  await f.playRadio();
  await new Promise(setImmediate);
  assert.equal(pending.length,1);
  f.change(false);
  assert.equal(f.radioAudio.volume,0.62);
  f.change(true);
  assert.equal(pending.length,2);
  pending[0]();
  await new Promise(setImmediate);
  assert.equal(f.radioAudio.volume,0.22);
  pending[1]();
  await new Promise(setImmediate);
  assert.equal(f.announcementAudio.paused,false);
  f.announcementAudio.pause();
  f.completeAnnouncement();
  assert.equal(f.radioAudio.volume,0.62);
});


test('active announcement survives render; opt-out immediately identifies radio and explicit opt-in resumes', async () => {
  const f=start(new Map(),{volume:0.70,lang:'tg'});
  await f.playRadio(); await new Promise(setImmediate);
  const active={message:'announcementPlaying',title:'Эълони намунавӣ',state:'playing'};
  const radio={message:'streamPlaying',title:'Fixture Radio',state:'playing'};
  assert.deepEqual(f.view(),active);
  f.updatePlayerState();
  assert.deepEqual(f.view(),active);
  f.announcementAudio.currentTime=15;
  f.change(false);
  assert.deepEqual(f.view(),radio);
  assert.equal(f.announcementAudio.paused,true);
  assert.equal(f.announcementAudio.currentTime,15);
  assert.equal(f.radioAudio.volume,0.70);
  assert.deepEqual(f.counters,{radio:1,announcement:1});
  f.updatePlayerState();
  assert.deepEqual(f.view(),radio);
  f.change(true); await new Promise(setImmediate);
  assert.deepEqual(f.view(),active);
  assert.equal(f.announcementAudio.currentTime,15);
  assert.deepEqual(f.counters,{radio:1,announcement:2});
  assert.equal(f.radioAudio.volume,0.22);
  f.retryCurrent();
  assert.deepEqual(f.view(),radio);
  assert.equal(f.radioAudio.volume,0.70);
});

test('pending and invalidated announcement promises never advertise the clip',async()=>{
  const pending=[];
  const f=start(new Map(),{volume:0.70,lang:'tg',pendingUnpaused:true,pending:()=>new Promise(r=>pending.push(r))});
  await f.playRadio(); await new Promise(setImmediate);
  const radio={message:'streamPlaying',title:'Fixture Radio',state:'playing'};
  f.updatePlayerState();
  assert.deepEqual(f.view(),radio);
  assert.equal(pending.length,1);
  f.change(false);
  assert.deepEqual(f.view(),radio);
  pending[0](); await new Promise(setImmediate);
  assert.deepEqual(f.view(),radio);
  assert.equal(f.announcementAudio.paused,true);
  assert.equal(f.radioAudio.volume,0.70);
  assert.deepEqual(f.counters,{radio:1,announcement:1});
});

test('opt-out updates both labels without waiting for periodic render', async()=>{
  const f=start(new Map(),{lang:'tg'});
  await f.playRadio(); await new Promise(setImmediate);
  f.change(false);
  assert.deepEqual(f.view(),{message:'streamPlaying',title:'Fixture Radio',state:'playing'});
});
