import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { announcementExpiryAllows, selectAnnouncementCandidates } from '../apps/web/js/announcement-playout.js';

const source = readFileSync(process.env.WAYLINE_PLAYER_UNDER_TEST||new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
function slice(start, stop) {
  const from=source.indexOf(start), to=source.indexOf(stop,from);
  assert.ok(from>=0&&to>from);
  return source.slice(from,to);
}

function start(store, { denied = false, readDenied = false, feed = null, volume = 0.75, muted = false, rejection = false, pending = null, pendingUnpaused = false, lang = "en", volumeWrite = "normal", clock = null } = {}) {
  const listeners = new Map();
  let writesDenied=denied,preferenceReads=0,preferenceWrites=0;
  const counters = { radio:0, announcement:0 }, playedUrls=[];
  const radioAudio = { src:'', paused:true, error:null, volume, muted, readyState:0, ended:false,
    removeAttribute(name){if(name==='src') this.src='';}, load(){this.error=null;this.readyState=0;},
    async play(){ counters.radio++; this.paused=false; this.readyState=4; }, pause(){ this.paused=true; } };
  let currentVolume=volume,volumeMode=volumeWrite,volumeWrites=0;
  Object.defineProperty(radioAudio,'volume',{get(){return currentVolume;},set(value){volumeWrites++;
    if(volumeMode==='ignore')return;
    if(volumeMode==='throw')throw new Error('Volume unsupported');
    if(volumeMode==='wrong'&&value===0.22){currentVolume=0.31;return;}
    currentVolume=value;
  }});
  const announcementAudio = { paused:true, ended:false, error:null, currentTime:0, readyState:4,
    async play(){ counters.announcement++; playedUrls.push(this.src); if(rejection)throw new Error("synthetic audio failure"); if(pendingUnpaused)this.paused=false; if(pending)await pending(); this.paused=false; }, pause(){ this.paused=true; }, load(){}, removeAttribute(){this.src="";} };
  const checkbox = { addEventListener(name,fn){ listeners.set(name,fn); } };
  const chip = {};
  const manualCards=[];
  const manualList={
    get children(){return manualCards;},
    get innerHTML(){return manualCards.map(card=>card.markup).join('');},
    set innerHTML(markup){manualCards.splice(0,manualCards.length,...(markup.match(/<article\b[\s\S]*?<\/article>/g)||[]).map(makeCard));},
    insertAdjacentHTML(where,markup){assert.equal(where,'beforeend');manualCards.push(makeCard(markup));}
  };
  function makeCard(markup){return {markup,set outerHTML(value){const i=manualCards.indexOf(this);manualCards[i]=makeCard(value);},remove(){manualCards.splice(manualCards.indexOf(this),1);}};}
  const nodes = { playButton:{attributes:new Map(),setAttribute(k,v){this.attributes.set(k,String(v));},getAttribute(k){return this.attributes.get(k)??null;}}, liveChip:{classList:{toggle(){}},querySelector(){return chip;}}, radioAudio, announcementAudio, announcementAutoPlay:checkbox, announcementPreferenceStatus:{dataset:{},textContent:'',removeAttribute(key){if(key==='data-i18n')delete this.dataset.i18n;}}, playerMessage:{}, messageList:manualList, publicAnnouncements:{classList:{add(){},remove(){}}} };
  const inertBody={};
  const ctx = {
    document:{body:inertBody,activeElement:inertBody,hidden:false},
    $: id=>nodes[id], navigator:{onLine:true,mediaSession:{}}, tx:key=>key, MediaMetadata:class { constructor(data){ Object.assign(this,data); } },
    localStorage:{
      getItem(key){if(key==='wayline-announcement-autoplay'){preferenceReads++;if(readDenied)throw new Error('synthetic read denied');}return store.get(key)??null;},
      setItem(key,value){ if(key==='wayline-announcement-autoplay')preferenceWrites++;if(writesDenied)throw new Error('synthetic storage unavailable'); store.set(key,value); },
    },
    clearReconnect(){}, loadAnnouncements(){},
    window:{setTimeout:()=>1,clearTimeout(){}}, announcementRetryDelayMs:()=>1000,
    Set, AbortSignal, Date:clock?class extends Date {static now(){return clock.now}}:Date, announcementExpiryAllows, selectAnnouncementCandidates, escape:value=>String(value??''),
    async fetch(path){
      assert.match(path, /company_slug=fixture-company/);
      return {ok:true,async json(){ return { announcements:feed.items }; }};
    },
    handlePlaybackFailure(error){ throw error; },
  };
  const setup = [
    slice('  const storageGet=', '  // Fail closed if the previous network-first service worker'),
    'let wantsPlayback=false,playbackAttempt=0,playbackFailureKey=null,reconnectTimer=null,reconnectAttempts=0,announcementSessionStartedAt=null,fulfilledRadioAttempt=null,confirmedRadioAttempt=null,pendingRadioAttempt=null;',
    'let selected={slug:"fixture",name:"Fixture Radio",streamUrl:"https://radio.invalid/stream",company_slug:"fixture-company"},lang='+JSON.stringify(lang)+',currentAnnouncement=null,announcementQueue='+
      (feed ? '[]' : '[{id:"fixture-message",title_en:"Fixture announcement",title_tg:"Эълони намунавӣ",retryAt:0}]') + ',announcementPlaybackAttempt=0,announcementRetryTimer=null,radioVolumeBeforeAnnouncement='+source.match(/radioVolumeBeforeAnnouncement=(null|1)(?:,|;)/)[1]+',announcementMixBlocked=false;',
    'let stationHint=null,announcementRequestSequence=0,announcementQueuedIds=new Set(),announcementPlayedIds=new Set();',
    slice('  async function cancelResponseBody(', '  function setStation(s)'),
    slice('  async function playRadio()', '  let mediaActionRoute=null;'),
    slice('  function autoAnnouncementsEnabled()', '  function resetAnnouncementState()'),
    slice('  function retryAnnouncement(item)', '  function completeAnnouncement()'),
    slice('  function completeAnnouncement()', '  async function loadAnnouncements('),
    feed ? slice('  async function loadAnnouncements(', "  $('announcementAudio').addEventListener('ended'") : '',
    slice("  const announcementAutoPlay=$('announcementAutoPlay');", "  if('serviceWorker'in navigator)"),
    'for(const item of announcementQueue){if(typeof announcementScope==="function")item.queuedScope=announcementScope();item.audio_languages=[lang];item.created_at=new Date(Date.now()).toISOString();}',
    '({playRadio,playNextAnnouncement,pauseRadio,loadAnnouncements,completeAnnouncement,updatePlayerState,retryCurrent:()=>retryAnnouncement(currentAnnouncement),queued:()=>announcementQueue.map(x=>x.id), expireHead:at=>{announcementQueue[0].expires_at=at}, setCompany:company=>{selected={...selected,company_slug:company}}, played:()=>Array.from(announcementPlayedIds)})',
  ].join('\n');
  const controls = vm.runInNewContext(setup,ctx);
  return { ...controls, checkbox, preferenceStatus:()=>nodes.announcementPreferenceStatus, preferenceOperations:()=>[preferenceReads,preferenceWrites], storageDenied:value=>{writesDenied=value;}, counters, radioAudio, announcementAudio, playedUrls, volumeWrites:()=>volumeWrites, volumeMode:m=>volumeMode=m, manualMarkup:()=>nodes.messageList.innerHTML,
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

test('announcement preference save failure is visible until an explicit save succeeds', async () => {
  const key='wayline-announcement-autoplay';
  for(const prior of [null,'true','false']){
    const store=new Map(prior===null?[]:[[key,prior]]), f=start(store,{denied:true});
    const initial=prior!=='false';
    assert.equal(f.checkbox.checked,initial);
    assert.equal(f.preferenceStatus().textContent,'');
    for(const checked of [!initial,initial]){
      f.change(checked);
      assert.equal(f.checkbox.checked,checked);
      assert.equal(f.preferenceStatus().textContent,'announcementPreferenceUnsaved');
      assert.equal(f.preferenceStatus().dataset.i18n,'announcementPreferenceUnsaved');
      assert.equal(store.get(key),prior??undefined);
      const reopened=start(store);
      assert.equal(reopened.checkbox.checked,initial);
      assert.equal(reopened.preferenceStatus().textContent,'');
    }
    f.storageDenied(false);
    f.change(!initial);
    assert.equal(store.get(key),String(!initial));
    assert.equal(f.preferenceStatus().textContent,'');
    assert.equal(f.preferenceStatus().dataset.i18n,undefined);
    assert.deepEqual(f.counters,{radio:0,announcement:0});
  }
});

test('duplicate feed IDs play once across enqueue, refresh, and completion while opt-out still applies', async () => {
  const item=(id,priority=0)=>({id,company_slug:'fixture-company',priority,created_at:new Date().toISOString(),audio_languages:['en']});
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

test('ignored volume assignment keeps radio and autoplay preference, no automatic attach/retry/consumption',async()=>{
 const store=new Map(),f=start(store,{volume:1,volumeWrite:'ignore'});
 await f.playRadio();await new Promise(setImmediate);
 assert.deepEqual(f.counters,{radio:1,announcement:0});
 assert.equal(f.announcementAudio.src,undefined);
 assert.equal(f.radioAudio.volume,1);assert.equal(f.radioAudio.paused,false);
 assert.equal(f.view().message,'announcementMixUnavailable');
 assert.equal(f.checkbox.checked,true);
 assert.equal(f.queued().join(','),'fixture-message');assert.equal(f.played().length,0);
 const writes=f.volumeWrites();
 await f.playNextAnnouncement();await f.playNextAnnouncement();
 f.change(false);f.change(true);await new Promise(setImmediate);
 assert.equal(f.volumeWrites(),writes);assert.equal(f.counters.announcement,0);
 assert.equal(f.view().message,'announcementMixUnavailable');
 assert.equal(store.get('wayline-announcement-autoplay'),'true');
});
test('throwing or malformed volume fails closed without auto muting, pausing or loading',async()=>{
 for(const [volume,volumeWrite] of [[0.9,'throw'],[NaN,'normal'],[-0.01,'normal']]){
  const f=start(new Map(),{volume,volumeWrite,muted:true});
  await f.playRadio();await new Promise(setImmediate);
  assert.equal(f.counters.announcement,0);
  assert.equal(f.announcementAudio.src,undefined);assert.equal(f.radioAudio.paused,false);
  assert.equal(f.radioAudio.muted,true);assert.ok(Object.is(f.radioAudio.volume,volume));
  assert.equal(f.played().length,0);
 }
});
test('already-low volume including zero can be accepted without setter write or raising gain',async()=>{
 for(const volume of [0,0.13,0.22]){
  const f=start(new Map(),{volume,volumeWrite:'ignore',muted:true});
  await f.playRadio();await new Promise(setImmediate);
  assert.equal(f.counters.announcement,1);assert.equal(f.radioAudio.volume,volume);
  f.completeAnnouncement();assert.equal(f.radioAudio.volume,volume);
  assert.equal(f.volumeWrites(),0);assert.equal(f.radioAudio.muted,true);
 }
});
test('resume that loses writable volume invalidates old overlay and does not consume or retry',async()=>{
 const f=start(new Map(),{volume:0.8});
 await f.playRadio();await new Promise(setImmediate);
 assert.equal(f.counters.announcement,1);
 f.change(false);assert.equal(f.radioAudio.volume,0.8);
 f.volumeMode('ignore');f.change(true);await new Promise(setImmediate);
 assert.equal(f.counters.announcement,1);assert.equal(f.announcementAudio.src,'');
 assert.equal(f.announcementAudio.paused,true);assert.equal(f.radioAudio.paused,false);
 assert.equal(f.queued().join(','),'fixture-message');assert.equal(f.played().length,0);
 assert.equal(f.radioAudio.volume,0.8);assert.equal(f.view().message,'announcementMixUnavailable');
});
test('mix-blocked feed still shows explicit manual audio and text while new queue does not grow',async()=>{
 const item={id:'keep',company_slug:'fixture-company',title_en:'Synthetic update',body_en:'Manual text',created_at:new Date().toISOString(),audio_languages:['en']};
 const feed={items:[item]},f=start(new Map(),{feed,volumeWrite:'ignore'});
 await f.playRadio();await new Promise(setImmediate);
 assert.match(f.manualMarkup(),/Manual text/);assert.match(f.manualMarkup(),/audio controls/);
 assert.equal(f.counters.announcement,0);assert.equal(f.queued().join(','),'keep');
 feed.items.push({...item,id:'later'});await f.loadAnnouncements();
 assert.equal(f.queued().join(','),'keep');assert.match(f.manualMarkup(),/later\/audio\/en/);
 assert.equal(f.played().length,0);
});

test('non-matching write readback restores original level before blocking',async()=>{
 const f=start(new Map(),{volume:0.84,volumeWrite:'wrong'});
 await f.playRadio();await new Promise(setImmediate);
 assert.equal(f.counters.announcement,0);assert.equal(f.volumeWrites(),2);
 assert.equal(f.radioAudio.volume,0.84);assert.equal(f.radioAudio.paused,false);
 assert.equal(f.view().message,'announcementMixUnavailable');
});

test('queued announcement expires while waiting and is discarded without marking played',async()=>{
 const clock={now:Date.now()},feed={items:[]},f=start(new Map(),{feed,clock});
 const item=(id,expires_at)=>({id,company_slug:'fixture-company',created_at:new Date(clock.now).toISOString(),audio_languages:['en'],expires_at});
 feed.items=[{...item('first',null),priority:5},{...item('expired',new Date(clock.now+1000).toISOString()),priority:4},item('next',null)];
 await f.playRadio();await new Promise(setImmediate);assert.deepEqual(f.playedUrls,['/api/v1/public/announcements/first/audio/en']);
 clock.now+=1000;f.completeAnnouncement();await new Promise(setImmediate);
 assert.deepEqual(f.playedUrls,['/api/v1/public/announcements/first/audio/en','/api/v1/public/announcements/next/audio/en']);
 assert.ok(!f.queued().includes('expired'));assert.ok(!f.played().includes('expired'));
});
test('explicit opt-in cannot resume an expired paused announcement',async()=>{
 const clock={now:Date.now()},f=start(new Map(),{clock});f.expireHead(new Date(clock.now+1).toISOString());
 await f.playRadio();await new Promise(setImmediate);assert.equal(f.counters.announcement,1);
 f.change(false);clock.now++;f.change(true);await new Promise(setImmediate);
 assert.equal(f.counters.announcement,1);assert.equal(f.announcementAudio.src,'');assert.equal(f.radioAudio.volume,0.75);assert.equal(f.played().length,0);assert.equal(f.queued().length,0);
});
test('retry after expiry is removed before retry delay or source attach',async()=>{
 const clock={now:Date.now()},f=start(new Map(),{clock,rejection:true});
 f.expireHead(new Date(clock.now+1000).toISOString());await f.playRadio();await new Promise(setImmediate);
 assert.equal(f.counters.announcement,1);clock.now+=1000;await f.playNextAnnouncement();
 assert.equal(f.counters.announcement,1);assert.equal(f.queued().length,0);assert.equal(f.played().length,0);assert.equal(f.radioAudio.volume,0.75);
});
test('queued item bound to original company cannot attach after selection identity changes',async()=>{
 const f=start(new Map());f.change(false);await f.playRadio();f.setCompany('replacement');f.change(true);await new Promise(setImmediate);
 assert.equal(f.counters.announcement,0);assert.equal(f.queued().length,0);assert.equal(f.played().length,0);
});
test('expiry while tentative play is pending cannot confirm or mark the item played',async()=>{
 const clock={now:Date.now()},pending=[];
 const f=start(new Map(),{clock,pendingUnpaused:true,pending:()=>new Promise(r=>pending.push(r))});
 f.expireHead(new Date(clock.now+1).toISOString());await f.playRadio();await new Promise(setImmediate);
 assert.equal(pending.length,1);clock.now++;pending[0]();await new Promise(setImmediate);
 assert.equal(f.announcementAudio.src,'');assert.equal(f.announcementAudio.paused,true);
 assert.equal(f.radioAudio.volume,0.75);assert.equal(f.queued().length,0);assert.equal(f.played().length,0);
});
test('absence from a later limited feed is not an invented withdrawal',async()=>{
 const clock={now:Date.now()},feed={items:[]},f=start(new Map(),{feed,clock});
 feed.items=[{id:'still-queued',company_slug:'fixture-company',created_at:new Date(clock.now).toISOString(),audio_languages:['en']}];
 await f.playRadio();await new Promise(setImmediate);assert.equal(f.counters.announcement,1);
 feed.items=[];await f.loadAnnouncements();
 assert.deepEqual(Array.from(f.queued()),['still-queued']);assert.equal(f.announcementAudio.paused,false);
});

test('unknown saved announcement preference is visible without startup writes or playback',()=>{
  const key='wayline-announcement-autoplay';
  for(const [prior,readDenied,unknown] of [[null,false,false],['true',false,false],['false',false,false],['',false,true],['FALSE',false,true],['junk',false,true],['false',true,true],[null,true,true]]){
    const store=new Map(prior===null?[]:[[key,prior]]),f=start(store,{readDenied,denied:true});
    assert.equal(f.checkbox.checked,readDenied||prior!=='false');
    assert.equal(f.preferenceStatus().textContent,unknown?'announcementPreferenceUnknown':'');
    assert.equal(f.preferenceStatus().dataset.i18n,unknown?'announcementPreferenceUnknown':undefined);
    assert.deepEqual(f.preferenceOperations(),[1,0]);assert.equal(store.get(key),prior??undefined);
    assert.deepEqual(f.counters,{radio:0,announcement:0});
    f.change(false);assert.equal(f.preferenceStatus().textContent,'announcementPreferenceUnsaved');assert.equal(store.get(key),prior??undefined);
    f.storageDenied(false);f.change(true);assert.equal(f.preferenceStatus().textContent,'');assert.equal(f.preferenceStatus().dataset.i18n,undefined);assert.deepEqual(f.preferenceOperations(),[1,2]);assert.equal(store.get(key),'true');assert.deepEqual(f.counters,{radio:0,announcement:0});
  }
});
