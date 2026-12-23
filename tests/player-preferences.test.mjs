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

function start(store, { denied = false, feed = null, volume = 0.75, muted = false, rejection = false, pending = null } = {}) {
  const listeners = new Map();
  const counters = { radio:0, announcement:0 }, playedUrls=[];
  const radioAudio = { src:'fixture', paused:true, error:null, volume, muted,
    async play(){ counters.radio++; this.paused=false; }, pause(){ this.paused=true; } };
  const announcementAudio = { paused:true,
    async play(){ counters.announcement++; playedUrls.push(this.src); if(rejection)throw new Error("synthetic audio failure"); if(pending)await pending(); this.paused=false; }, pause(){ this.paused=true; }, load(){}, removeAttribute(){this.src="";} };
  const checkbox = { addEventListener(name,fn){ listeners.set(name,fn); } };
  const nodes = { radioAudio, announcementAudio, announcementAutoPlay:checkbox, playerMessage:{}, messageList:{}, publicAnnouncements:{classList:{add(){},remove(){}}} };
  const ctx = {
    $: id=>nodes[id], navigator:{onLine:true}, tx:key=>key,
    localStorage:{
      getItem:key=>store.get(key)??null,
      setItem(key,value){ if(denied)throw new Error('synthetic storage unavailable'); store.set(key,value); },
    },
    updatePlayerState(){}, syncMediaSession(){}, clearReconnect(){}, loadAnnouncements(){},
    window:{setTimeout:()=>1,clearTimeout(){}}, announcementRetryDelayMs:()=>1000,
    Set, AbortSignal, selectAnnouncementCandidates, escape:value=>String(value??''),
    async fetch(path){
      assert.match(path, /company_slug=fixture-company/);
      return {ok:true,async json(){ return { announcements:feed.items }; }};
    },
    handlePlaybackFailure(error){ throw error; },
  };
  const setup = [
    slice('  const storageGet=', '  const i18n='),
    'let wantsPlayback=false,playbackAttempt=0,playbackFailureKey=null,reconnectAttempts=0,announcementSessionStartedAt=null;',
    'let selected={slug:"fixture",company_slug:"fixture-company"},lang="en",currentAnnouncement=null,announcementQueue='+
      (feed ? '[]' : '[{id:"fixture-message",retryAt:0}]') + ',announcementPlaybackAttempt=0,announcementRetryTimer=null,radioVolumeBeforeAnnouncement='+source.match(/radioVolumeBeforeAnnouncement=(null|1);/)[1]+';',
    'let announcementRequestSequence=0,announcementQueuedIds=new Set(),announcementPlayedIds=new Set();',
    slice('  async function playRadio()', "  if('mediaSession' in navigator)"),
    slice('  function autoAnnouncementsEnabled()', '  function resetAnnouncementState()'),
    slice('  function retryAnnouncement(item)', '  function completeAnnouncement()'),
    slice('  function completeAnnouncement()', '  async function loadAnnouncements('),
    feed ? slice('  async function loadAnnouncements()', "  $('announcementAudio').addEventListener('ended'") : '',
    slice("  const announcementAutoPlay=$('announcementAutoPlay');", "  if('serviceWorker'in navigator)"),
    '({playRadio,playNextAnnouncement,pauseRadio,loadAnnouncements,completeAnnouncement})',
  ].join('\n');
  const controls = vm.runInNewContext(setup,ctx);
  return { ...controls, checkbox, counters, radioAudio, announcementAudio, playedUrls,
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
