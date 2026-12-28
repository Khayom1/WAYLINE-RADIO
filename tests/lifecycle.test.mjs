import {readFileSync} from 'node:fs';import vm from 'node:vm';import {test} from 'node:test';import {selectAnnouncementCandidates} from '../apps/web/js/announcement-playout.js';import assert from 'node:assert/strict';
const src=readFileSync(process.env.WAYLINE_PLAYER_UNDER_TEST||new URL('../apps/web/js/player.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('(() => {'),src.indexOf('  applyLang();loadStations();'))+
  `globalThis.fixture={
    setup(){selected={name:'Synthetic station',slug:'synthetic-radio',company_slug:'synthetic',streamUrl:'https://radio.invalid/fake'};announcementQueue=[{id:'fixture',attempts:0,queuedScope:announcementScope(),audio_languages:[lang],created_at:new Date().toISOString()}];},
    playRadio,pauseRadio,updatePlayerState,playNextAnnouncement,activeAnnouncement,
    intent:()=>wantsPlayback, currentAnnouncementId:()=>currentAnnouncement?.id, queued:()=>announcementQueue.map(x=>x.id),
    setLocale(l){lang=l;updatePlayerState();},
    localize:tx,
    switchStation(){setStation({name:'Other',company_slug:'other',streamUrl:'https://radio.invalid/other'});},
    choose(s){setStation(s);},queueSynthetic(){announcementQueue=[{id:'fixture',attempts:0,queuedScope:announcementScope(),audio_languages:[lang],created_at:new Date().toISOString()}];announcementQueuedIds.add('fixture');},refreshStationStatus,clearStation,
  };})();`;
function fixture(){
 const nodes=new Map(),events=new Map(),winEvents=new Map(),mediaHandlers=new Map();let rejectMediaHandler=false;
 let resolvePlay,playCalls=0,overlayPlays=0,overlayLoads=0,radioPauses=0,seq=0,attached=[],loadWithSource=0,catalog=[];const timers=new Map();
 let rawSrc='https://radio.invalid/fake';
 const radio={ended:false,get src(){return rawSrc;},set src(v){rawSrc=v;if(v)attached.push(v);},paused:true,error:null,readyState:1,volume:0.8,
  load(){if(this.src)loadWithSource++;this.readyState=0;this.paused=true;this.error=null;this.ended=false;},removeAttribute(){this.src='';},pause(){radioPauses++;this.paused=true;},
  play(){playCalls++;this.paused=false;return new Promise(resolve=>resolvePlay=resolve);},
  addEventListener(e,fn){events.set('radio:'+e,fn);}};
 const ann={paused:true,error:null,ended:false,readyState:0,src:'',load(){overlayLoads++;this.readyState=0;},pause(){this.paused=true;},removeAttribute(){this.src='';},async play(){overlayPlays++;this.paused=false;this.readyState=4;},addEventListener(e,fn){events.set('ann:'+e,fn);}};
 const node=id=>{if(id==='radioAudio')return radio;if(id==='announcementAudio')return ann;if(!nodes.has(id))nodes.set(id,{innerHTML:'',children:[],textContent:'',checked:true,dataset:{},contains(candidate){return candidate?.container===this;},classList:{toggle(){},add(){},remove(){}},querySelector(){return node('chip');},attributes:new Map(),setAttribute(k,v){this.attributes.set(k,String(v));},getAttribute(k){return this.attributes.get(k)??null;},addEventListener(e,fn){events.set(id+':'+e,fn);}});return nodes.get(id);};
 const environment={document:{getElementById:node,querySelectorAll:()=>[],documentElement:{}},localStorage:{getItem:()=>null,setItem(){}},navigator:{onLine:true,mediaSession:{setActionHandler(name,fn){if(rejectMediaHandler)throw Error('synthetic unsupported registration');mediaHandlers.set(name,fn);}}},window:{addEventListener:(n,fn)=>winEvents.set(n,fn),setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)},MediaMetadata:class{constructor(data){Object.assign(this,data)}},AbortSignal,console,fetch:async url=>({ok:true,json:async()=>url.includes('/stations')?{stations:catalog}:{announcements:[]}}),selectAnnouncementCandidates,announcementRetryDelayMs:()=>1000};
 vm.runInNewContext(code,environment);
 const app=environment.fixture;app.setup();return {app,radio,ann,node,clickStation(row){const container=node('stationCards'),button={container,isConnected:true,disabled:false,dataset:{slug:row.slug,selection:JSON.stringify([row.company_slug,row.slug])}}; events.get('stationCards:click')({target:{closest(selector){return selector==='[data-slug]'?button:null;}}});},media:environment.navigator.mediaSession,mediaHandler:name=>mediaHandlers.get(name),rejectHandler:()=>{rejectMediaHandler=true;},pageHide:()=>winEvents.get('pagehide')?.(),pageShow:()=>winEvents.get('pageshow')?.(),hidden:value=>{environment.document.hidden=value;},resolve:()=>resolvePlay(),captureResolve:()=>resolvePlay,fire:(n)=>events.get('radio:'+n)?.(),fireAnn:n=>events.get('ann:'+n)?.(),overlay:()=>[overlayLoads,overlayPlays],radioPauses:()=>radioPauses,attached,loadWithSource:()=>loadWithSource,playCalls:()=>playCalls,timers,online:()=>{environment.navigator.onLine=true;winEvents.get('online')?.();},offline:()=>{environment.navigator.onLine=false;winEvents.get('offline')?.();},async catalog(rows){catalog=rows;await app.refreshStationStatus();}};
}
test('pending unpaused radio is not confirmed and cannot start automatic announcements; locale render stays honest',async()=>{
 const f=fixture(),pending=f.app.playRadio();
 assert.equal(f.radio.paused,false);assert.equal(f.radio.readyState,1);
 for(const lang of ['en','ru','tg']){f.app.setLocale(lang);assert.equal(f.node('playerMessage').textContent,f.app.localize('streamBuffering'));assert.equal(f.node('chip').textContent,f.app.localize('streamBuffering'));await f.app.playNextAnnouncement();}
 assert.deepEqual(f.overlay(),[0,0]);assert.equal(f.app.intent(),true);
 // A real locale refresh discards old queued language and fetches a new feed.
 f.app.queueSynthetic();
 f.radio.readyState=3;f.resolve();await pending;
 await f.app.playNextAnnouncement();assert.deepEqual(f.overlay(),[1,1]);assert.equal(f.radio.volume,0.22);
 f.radio.readyState=1;f.fire('waiting');assert.equal(f.node('playerMessage').textContent,f.app.localize('streamBuffering'));assert.equal(f.radio.volume,0.8);assert.equal(f.ann.paused,true);await f.app.playNextAnnouncement();assert.deepEqual(f.overlay(),[1,1]);
 f.radio.readyState=3;f.fire('playing');await new Promise(setImmediate);assert.deepEqual(f.overlay(),[1,2]);assert.equal(f.radio.volume,0.22);
 f.fire('playing');await new Promise(setImmediate);assert.deepEqual(f.overlay(),[1,2]);
 f.app.pauseRadio();assert.equal(f.radio.volume,0.8);assert.equal(f.app.intent(),false);
});
test('late fulfillment and stray playing after cancel do not confirm or launch overlays',async()=>{
 const f=fixture(),pending=f.app.playRadio();f.app.pauseRadio();
 f.radio.readyState=4;f.radio.paused=false;f.fire('playing');f.resolve();await pending;
 assert.equal(f.app.intent(),false);assert.notEqual(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));assert.deepEqual(f.overlay(),[0,0]);
});
test('opt-out remains respected with confirmed fake radio',async()=>{
 const f=fixture(),pending=f.app.playRadio();f.node('announcementAutoPlay').checked=false;f.radio.readyState=3;f.resolve();await pending;await f.app.playNextAnnouncement();
 assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));assert.deepEqual(f.overlay(),[0,0]);
});

test('old station play completion cannot confirm a newly selected pending station',async()=>{
 const f=fixture(),old=f.app.playRadio(),finishOld=f.captureResolve();
 f.app.switchStation();const current=f.app.playRadio();const finishNew=f.captureResolve();
 f.radio.readyState=1;f.radio.paused=false;finishOld();await old;f.fire('playing');await f.app.playNextAnnouncement();
 assert.equal(f.node('playerMessage').textContent,f.app.localize('streamBuffering'));
 assert.equal(f.app.intent(),true);assert.equal(f.overlay()[1],0);
 f.radio.readyState=3;finishNew();await current;assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));
 assert.equal(f.overlay()[1],0);
});

const managed=(live)=>({name:'Managed',slug:'managed',company_slug:'synthetic',streamUrl:'/stream/managed',is_live:live});
test('configured selection and poll do not attach/load stream while idle, deliberate Play does',async()=>{
 const f=fixture();
 f.app.choose(managed(true));f.app.setLocale('tg');await f.catalog([managed(true)]);
 assert.equal(f.radio.src,'');assert.equal(f.attached.length,0);assert.equal(f.loadWithSource(),0);
 const pending=f.app.playRadio();assert.equal(f.radio.src,'/stream/managed');assert.equal(f.attached.length,1);assert.equal(f.playCalls(),1);
 f.app.pauseRadio();assert.equal(f.radio.src,'');assert.equal(f.app.intent(),false);f.resolve();await pending;assert.equal(f.timers.size,0);
});
test('managed offline idle never loads, explicit active recovery reconnects once after station returns',async()=>{
 const f=fixture();f.app.choose(managed(false));assert.equal(f.radio.src,'');
 await f.catalog([managed(true)]);assert.equal(f.attached.length,0);assert.equal(f.loadWithSource(),0);
 const pending=f.app.playRadio();f.radio.readyState=3;f.resolve();await pending;
 await f.catalog([managed(false)]);assert.equal(f.radio.src,'');assert.equal(f.app.intent(),true);
 await f.catalog([managed(true)]);assert.equal(f.radio.src,'/stream/managed');assert.equal(f.playCalls(),2);
 f.radio.readyState=3;f.resolve();await new Promise(setImmediate);
 f.app.pauseRadio();assert.equal(f.radio.src,'');await f.catalog([managed(false)]);await f.catalog([managed(true)]);assert.equal(f.playCalls(),2);
});
test('duplicate OS-style Play does not spawn a second pending request; explicit cancellation releases transport',async()=>{
 const f=fixture();f.app.choose(managed(true));
 const p=f.app.playRadio();void f.app.playRadio();assert.equal(f.playCalls(),1);f.app.pauseRadio();f.resolve();await p;
 assert.equal(f.radio.src,'');assert.equal(f.timers.size,0);
});

test('offline explicit intent does not bind stream; online timer is cancellable before connection',async()=>{
 const f=fixture();f.app.choose(managed(true));f.offline();const offlineAttempt=f.app.playRadio();
 assert.equal(f.radio.src,'');assert.equal(f.playCalls(),0);assert.equal(f.app.intent(),true);await offlineAttempt;
 f.online();assert.equal(f.timers.size,1);f.app.pauseRadio();assert.equal(f.timers.size,0);assert.equal(f.radio.src,'');assert.equal(f.playCalls(),0);
});
test('managed source selection changes and terminal format error release stream without auto retry',async()=>{
 const f=fixture();f.app.choose(managed(true));const p=f.app.playRadio();
 f.radio.error={code:4};f.fire('error');assert.equal(f.radio.src,'');assert.equal(f.app.intent(),false);assert.equal(f.timers.size,0);
 f.resolve();await p;f.app.switchStation();assert.equal(f.radio.src,'');assert.equal(f.playCalls(),1);
});
test('stale error and ended events lacking current media evidence do not interrupt confirmed new playback',async()=>{
 const f=fixture();f.app.choose(managed(true));const pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;
 assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));
 f.radio.error=null;f.radio.ended=false;f.fire('error');f.fire('ended');
 assert.equal(f.timers.size,0);assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));assert.equal(f.app.intent(),true);
});
test('current ended stream retries once while intent retained and Pause cancels',async()=>{
 const f=fixture();f.app.choose(managed(true));const p=f.app.playRadio();f.radio.readyState=4;f.resolve();await p;
 f.radio.ended=true;f.radio.paused=true;f.fire('ended');f.fire('ended');
 assert.equal(f.timers.size,1);assert.equal(f.node('playerMessage').textContent,f.app.localize('streamReconnecting'));assert.equal(f.app.intent(),true);
 f.app.pauseRadio();assert.equal(f.timers.size,0);assert.equal(f.app.intent(),false);assert.equal(f.radio.src,'');
});
test('current error invalidates pending success, keeps retry intent, no extra timer',async()=>{
 const f=fixture();f.app.choose(managed(true));const p=f.app.playRadio();f.radio.error={code:2};f.fire('error');f.fire('error');
 assert.equal(f.timers.size,1);f.radio.error=null;f.radio.readyState=4;f.resolve();await p;
 assert.equal(f.node('playerMessage').textContent,f.app.localize('streamReconnecting'));assert.equal(f.timers.size,1);assert.equal(f.app.intent(),true);assert.equal(f.overlay()[1],0);
 f.app.pauseRadio();assert.equal(f.timers.size,0);
});
test('declared media session intent lets OS offer Pause during pending, without announcing actual playing',async()=>{
 const f=fixture();f.app.choose(managed(true));assert.equal(f.media.playbackState,'paused');const p=f.app.playRadio();f.radio.paused=true;f.radio.readyState=1;f.app.updatePlayerState();assert.equal(f.media.playbackState,'playing');assert.equal(f.node('playerMessage').textContent,f.app.localize('streamBuffering'));assert.equal(f.overlay()[1],0);
 f.app.pauseRadio();f.resolve();await p;assert.equal(f.media.playbackState,'paused');assert.equal(f.app.intent(),false);
});
test('stale ended event alone does not pause a confirmed active announcement',async()=>{
 const f=fixture(),p=f.app.playRadio();f.radio.readyState=4;f.resolve();await p;await f.app.playNextAnnouncement();
 assert.deepEqual(f.overlay(),[1,1]);assert.equal(f.ann.paused,false);f.radio.ended=false;f.fire('ended');
 assert.deepEqual(f.overlay(),[1,1]);assert.equal(f.ann.paused,false);assert.equal(f.radio.volume,0.22);assert.equal(f.timers.size,0);
});
test('real ended source resumes only via one scheduled retry with current intent',async()=>{
 const f=fixture();f.app.choose(managed(true));const p=f.app.playRadio();f.radio.readyState=4;f.resolve();await p;
 f.radio.ended=true;f.radio.paused=true;f.fire('ended');assert.equal(f.timers.size,1);
 const [id,run]=f.timers.entries().next().value;f.timers.delete(id);const retry=run();assert.equal(f.playCalls(),2);f.radio.readyState=4;f.resolve();await retry;
 assert.equal(f.timers.size,0);assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));f.app.pauseRadio();assert.equal(f.radio.src,'');
});

test('stale announcement ended or error without media evidence preserves current item and duck',async()=>{
 const f=fixture(),pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;await f.app.playNextAnnouncement();
 assert.equal(f.app.currentAnnouncementId(),'fixture');const vol=f.radio.volume;
 f.ann.ended=false;f.ann.error=null;f.fireAnn('error');f.fireAnn('ended');
 assert.equal(f.app.currentAnnouncementId(),'fixture');assert.equal(f.radio.volume,vol);assert.deepEqual(Array.from(f.app.queued()),['fixture']);
});
test('genuine current announcement end completes once; duplicate old event cannot pop next queue',async()=>{
 const f=fixture(),pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;await f.app.playNextAnnouncement();
 f.ann.ended=true;f.ann.paused=true;f.fireAnn('ended');assert.equal(f.app.currentAnnouncementId(),undefined);assert.equal(f.radio.volume,0.8);
 f.fireAnn('ended');assert.equal(f.radio.volume,0.8);assert.equal(f.app.queued().length,0);
});
test('genuine current announcement error retries once; old error after pause does not consume queue',async()=>{
 const f=fixture(),pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;await f.app.playNextAnnouncement();
 f.ann.error={code:2};f.fireAnn('error');assert.equal(f.app.currentAnnouncementId(),undefined);assert.equal(f.radio.volume,0.8);assert.equal(f.timers.size,1);
 const g=fixture(),p=g.app.playRadio();g.radio.readyState=4;g.resolve();await p;await g.app.playNextAnnouncement();
 g.app.pauseRadio();g.ann.error={code:2};g.fireAnn('error');assert.equal(g.app.currentAnnouncementId(),'fixture');assert.deepEqual(Array.from(g.app.queued()),['fixture']);
});

test('catalog company replacement or ambiguous selected slug ends exact pending playback without substitution',async()=>{
 for(const rows of [[{...managed(true),company_slug:'replacement'}],[managed(true),{...managed(true),company_slug:'other'}],[{...managed(true),company_slug:undefined}]]){
  const f=fixture();f.app.choose(managed(true));const pending=f.app.playRadio();const finishOld=f.captureResolve();
  assert.equal(f.playCalls(),1);assert.equal(f.radio.src,'/stream/managed');
  await f.catalog(rows);
  assert.equal(f.app.intent(),false);assert.equal(f.radio.src,'');assert.equal(f.node('playButton').disabled,true);
  assert.equal(f.media.metadata,null);assert.equal(f.timers.size,0);
  f.radio.readyState=4;finishOld();await pending;f.fire('playing');
  assert.equal(f.playCalls(),1);assert.equal(f.overlay()[1],0);assert.equal(f.app.intent(),false);
  await f.catalog([managed(true)]);assert.equal(f.node('playButton').disabled,true);assert.equal(f.playCalls(),1);
 }
});
test('active confirmed scope change clears prior announcement and never reuses playback across company',async()=>{
 const f=fixture();f.app.choose(managed(true));const pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;
 f.app.queueSynthetic();await f.app.playNextAnnouncement();
 assert.equal(f.app.intent(),true);assert.equal(f.app.currentAnnouncementId(),'fixture');assert.equal(f.ann.paused,false);assert.equal(f.radio.volume,0.22);
 await f.catalog([{...managed(true),company_slug:'replacement',name:'Other company'}]);
 assert.equal(f.app.currentAnnouncementId(),undefined);assert.equal(f.app.queued().length,0);assert.equal(f.ann.src,'');assert.equal(f.ann.paused,true);assert.equal(f.radio.volume,0.8);
 assert.equal(f.radio.src,'');assert.equal(f.radio.paused,true);assert.equal(f.app.intent(),false);assert.equal(f.media.metadata,null);
 assert.equal(f.node('playButton').disabled,true);assert.equal(f.timers.size,0);assert.equal(f.playCalls(),1);
});


const currentRadio={name:'Synthetic station',slug:'synthetic-radio',company_slug:'synthetic',streamUrl:'https://radio.invalid/fake'};
const otherRadio={name:'Other station',slug:'other-radio',company_slug:'synthetic',streamUrl:'https://radio.invalid/other'};

test('current ordinary station card is idempotent while explicit Play is pending',async()=>{
 const f=fixture();await f.catalog([currentRadio,otherRadio]);
 const pending=f.app.playRadio();
 const before={pauses:f.radioPauses(),plays:f.playCalls(),attached:[...f.attached],queued:[...f.app.queued()],overlay:f.overlay()};
 assert.equal(f.app.intent(),true);assert.equal(f.radio.src,currentRadio.streamUrl);
 f.clickStation(currentRadio);
 // The same already-selected ordinary station is not a station switch.
 assert.equal(f.app.intent(),true);
 assert.equal(f.radio.src,currentRadio.streamUrl);
 assert.equal(f.radio.paused,false);
 assert.deepEqual({pauses:f.radioPauses(),plays:f.playCalls(),attached:[...f.attached],queued:[...f.app.queued()],overlay:f.overlay()},before);
 f.radio.readyState=4;f.resolve();await pending;await new Promise(setImmediate);
 assert.equal(f.app.intent(),true);assert.equal(f.playCalls(),1);
 assert.equal(f.app.currentAnnouncementId(),'fixture');
});

test('current ordinary station card preserves confirmed radio and announcement; a different station still resets',async()=>{
 const f=fixture();await f.catalog([currentRadio,otherRadio]);
 const pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;await new Promise(setImmediate);
 assert.equal(f.app.intent(),true);assert.equal(f.app.currentAnnouncementId(),'fixture');
 assert.equal(f.radio.volume,0.22);assert.equal(f.ann.paused,false);
 const before={pauses:f.radioPauses(),plays:f.playCalls(),attached:[...f.attached],queued:[...f.app.queued()],overlay:f.overlay(),annSource:f.ann.src};
 f.clickStation(currentRadio);
 assert.equal(f.app.intent(),true);assert.equal(f.radio.src,currentRadio.streamUrl);
 assert.equal(f.radio.paused,false);assert.equal(f.ann.paused,false);assert.equal(f.radio.volume,0.22);
 assert.equal(f.app.currentAnnouncementId(),'fixture');
 assert.deepEqual({pauses:f.radioPauses(),plays:f.playCalls(),attached:[...f.attached],queued:[...f.app.queued()],overlay:f.overlay(),annSource:f.ann.src},before);
 f.clickStation(otherRadio);
 assert.equal(f.app.intent(),false);assert.equal(f.radio.src,'');assert.equal(f.radio.paused,true);
 assert.equal(f.ann.paused,true);assert.equal(f.radio.volume,0.8);assert.equal(f.app.queued().length,0);
 assert.equal(f.node('trackName').textContent,otherRadio.name);assert.equal(f.playCalls(),1);
});

test('current ordinary station card preserves the exact pending reconnect timer and still allows Pause',async()=>{
 const f=fixture();await f.catalog([currentRadio,otherRadio]);
 const pending=f.app.playRadio();f.radio.error={code:2};f.fire('error');
 const timers=[...f.timers];assert.equal(timers.length,1);
 const queued=[...f.app.queued()],plays=f.playCalls(),pauses=f.radioPauses();
 f.clickStation(currentRadio);
 assert.deepEqual([...f.timers],timers);
 assert.deepEqual([...f.app.queued()],queued);
 assert.equal(f.app.intent(),true);assert.equal(f.playCalls(),plays);assert.equal(f.radioPauses(),pauses);
 f.app.pauseRadio();assert.equal(f.timers.size,0);f.resolve();await pending;
 assert.equal(f.app.intent(),false);assert.equal(f.radio.src,'');
});

test('retained media handlers cannot operate on a replacement or ABA station',async()=>{
 const f=fixture(),a=managed(true),b={...a,slug:'other',streamUrl:'/stream/other'};
 f.app.choose(a);const oldPlay=f.mediaHandler('play'),oldPause=f.mediaHandler('pause');
 f.app.choose(b);oldPlay();assert.equal(f.playCalls(),0);
 const bPlay=f.mediaHandler('play'),bPause=f.mediaHandler('pause');
 f.app.choose(a);bPlay();oldPlay();assert.equal(f.playCalls(),0);
 const currentPlay=f.mediaHandler('play'),currentPause=f.mediaHandler('pause');
 assert.notEqual(currentPlay,oldPlay);assert.notEqual(currentPause,bPause);
 currentPlay();assert.equal(f.playCalls(),1);assert.equal(f.radio.src,a.streamUrl);
 oldPause();bPause();assert.equal(f.app.intent(),true);assert.equal(f.radio.src,a.streamUrl);
 currentPause();assert.equal(f.app.intent(),false);assert.equal(f.radio.src,'');
 f.resolve();await new Promise(setImmediate);
 f.app.clearStation();assert.equal(f.mediaHandler('play'),null);currentPlay();assert.equal(f.playCalls(),1);
});
test('same selection metadata refresh retains handlers; source replacement independently retires',async()=>{
 const f=fixture(),a=managed(true);
 f.app.choose(a);const first=f.mediaHandler('play'),pause=f.mediaHandler('pause');
 await f.catalog([{...a,name:'Renamed'}]);assert.equal(f.mediaHandler('play'),first);
 await f.catalog([{...a,streamUrl:'/stream/replacement'}]);first();assert.equal(f.playCalls(),0);
 const current=f.mediaHandler('play');current();assert.equal(f.radio.src,'/stream/replacement');
 pause();assert.equal(f.app.intent(),true);f.mediaHandler('pause')();f.resolve();await new Promise(setImmediate);
});
test('ordinary hidden page allows current handler but pagehide retires and pageshow never autoplays',async()=>{
 const f=fixture(),a=managed(true);f.app.choose(a);await f.catalog([a]);
 const play=f.mediaHandler('play'),pause=f.mediaHandler('pause');
 f.hidden(true);play();assert.equal(f.playCalls(),1);assert.equal(f.app.intent(),true);
 f.pageHide();assert.equal(f.mediaHandler('play'),null);assert.equal(f.mediaHandler('pause'),null);
 pause();assert.equal(f.app.intent(),true);f.pageShow();const fresh=f.mediaHandler('pause');assert.notEqual(fresh,pause);
 assert.equal(f.playCalls(),1);pause();assert.equal(f.app.intent(),true);fresh();assert.equal(f.app.intent(),false);
 play();assert.equal(f.playCalls(),1);f.resolve();await new Promise(setImmediate);
});
test('failed handler removal and replacement cannot revive obsolete callbacks',()=>{
 const f=fixture();f.app.choose(managed(true));const old=f.mediaHandler('play');
 f.rejectHandler();f.app.choose({...managed(true),slug:'other',streamUrl:'/stream/other'});
 old();assert.equal(f.playCalls(),0);
});

test('captured obsolete pause cannot cancel a current pending play',async()=>{
 const f=fixture(),a=managed(true);f.app.choose(a);const oldPause=f.mediaHandler('pause');
 f.app.choose({...a,slug:'new',streamUrl:'/stream/new'});
 f.mediaHandler('play')();assert.equal(f.app.intent(),true);
 oldPause();assert.equal(f.app.intent(),true);assert.equal(f.radio.src,'/stream/new');
 f.mediaHandler('pause')();assert.equal(f.app.intent(),false);f.resolve();await new Promise(setImmediate);
});

async function confirmedAnnouncementFixture(){
 const f=fixture(),pending=f.app.playRadio();f.radio.readyState=4;f.resolve();await pending;await f.app.playNextAnnouncement();
 assert.equal(f.overlay()[1],1);assert.equal(f.app.currentAnnouncementId(),'fixture');assert.equal(f.node('playerMessage').textContent,f.app.localize('announcementPlaying'));
 assert.equal(f.media.metadata.album,'WAYLINE RADIO · Announcement');return f;
}
test('announcement waiting and stalled project buffering not a confirmed active announcement',async()=>{
 const f=await confirmedAnnouncementFixture(),source=f.ann.src,counts=f.overlay(),vol=f.radio.volume;
 for(const event of ['waiting','stalled']){
  f.ann.readyState=2;assert.equal(f.ann.paused,false);f.fireAnn(event);
  assert.equal(f.node('playerMessage').textContent,f.app.localize('announcementBuffering'));
  assert.equal(f.media.metadata.album,'WAYLINE RADIO');assert.equal(f.app.intent(),true);
  assert.equal(f.ann.src,source);assert.equal(f.radio.volume,vol);assert.deepEqual(f.overlay(),counts);
  f.ann.readyState=3;f.fireAnn('playing');
  assert.equal(f.node('playerMessage').textContent,f.app.localize('announcementPlaying'));
  assert.equal(f.media.metadata.album,'WAYLINE RADIO · Announcement');assert.deepEqual(f.overlay(),counts);
 }
});
test('announcement rendered while buffered cannot be called active simply because its play fulfilled',async()=>{
 const f=await confirmedAnnouncementFixture();f.ann.readyState=1;f.app.updatePlayerState();
 assert.equal(f.app.activeAnnouncement(),null);
 assert.equal(f.media.metadata.album,'WAYLINE RADIO');
 assert.equal(f.node('playerMessage').textContent,f.app.localize('announcementBuffering'));
});
test('source mismatch cannot retain announcement title despite a fulfilled attempt',async()=>{
 const f=await confirmedAnnouncementFixture(),source=f.ann.src,counts=f.overlay();
 f.ann.src='/fixture/replacement';f.app.updatePlayerState();
 assert.equal(f.app.activeAnnouncement(),null);assert.equal(f.media.metadata.album,'WAYLINE RADIO');
 assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));
 f.ann.src=source;f.fireAnn('playing');assert.equal(f.media.metadata.album,'WAYLINE RADIO · Announcement');assert.deepEqual(f.overlay(),counts);
});
test('native announcement pause refreshes presentation but does not retire or restart',async()=>{
 const f=await confirmedAnnouncementFixture(),source=f.ann.src,counts=f.overlay();
 f.ann.paused=true;f.fireAnn('pause');
 assert.equal(f.node('playerMessage').textContent,f.app.localize('streamPlaying'));assert.equal(f.media.metadata.album,'WAYLINE RADIO');
 assert.equal(f.app.currentAnnouncementId(),'fixture');assert.equal(f.ann.src,source);assert.deepEqual(f.overlay(),counts);assert.equal(f.radio.volume,0.22);
 f.ann.paused=false;f.fireAnn('playing');assert.equal(f.media.metadata.album,'WAYLINE RADIO · Announcement');assert.deepEqual(f.overlay(),counts);
});
