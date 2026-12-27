import {readFileSync} from 'node:fs';import vm from 'node:vm';import {test} from 'node:test';import assert from 'node:assert/strict';
const src=readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('(() => {'),src.indexOf('  applyLang();loadStations();'))+
  `globalThis.fixture={
    setup(){selected={name:'Synthetic station',company_slug:'synthetic',streamUrl:'https://radio.invalid/fake'};announcementQueue=[{id:'fixture',attempts:0}];},
    playRadio,pauseRadio,updatePlayerState,playNextAnnouncement,activeAnnouncement,
    intent:()=>wantsPlayback, currentAnnouncementId:()=>currentAnnouncement?.id, queued:()=>announcementQueue.map(x=>x.id),
    setLocale(l){lang=l;updatePlayerState();},
    localize:tx,
    switchStation(){setStation({name:'Other',company_slug:'other',streamUrl:'https://radio.invalid/other'});},
    choose(s){setStation(s);},refreshStationStatus,clearStation,
  };})();`;
function fixture(){
 const nodes=new Map(),events=new Map(),winEvents=new Map();
 let resolvePlay,playCalls=0,overlayPlays=0,overlayLoads=0,radioPauses=0,seq=0,attached=[],loadWithSource=0,catalog=[];const timers=new Map();
 let rawSrc='https://radio.invalid/fake';
 const radio={ended:false,get src(){return rawSrc;},set src(v){rawSrc=v;if(v)attached.push(v);},paused:true,error:null,readyState:1,volume:0.8,
  load(){if(this.src)loadWithSource++;this.readyState=0;this.paused=true;this.error=null;this.ended=false;},removeAttribute(){this.src='';},pause(){radioPauses++;this.paused=true;},
  play(){playCalls++;this.paused=false;return new Promise(resolve=>resolvePlay=resolve);},
  addEventListener(e,fn){events.set('radio:'+e,fn);}};
 const ann={paused:true,error:null,ended:false,src:'',load(){overlayLoads++;},pause(){this.paused=true;},removeAttribute(){this.src='';},async play(){overlayPlays++;this.paused=false;},addEventListener(e,fn){events.set('ann:'+e,fn);}};
 const node=id=>{if(id==='radioAudio')return radio;if(id==='announcementAudio')return ann;if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',checked:true,dataset:{},classList:{toggle(){},add(){},remove(){}},querySelector(){return node('chip');},setAttribute(){},addEventListener(e,fn){events.set(id+':'+e,fn);}});return nodes.get(id);};
 const environment={document:{getElementById:node,querySelectorAll:()=>[],documentElement:{}},localStorage:{getItem:()=>null,setItem(){}},navigator:{onLine:true,mediaSession:{setActionHandler(){}}},window:{addEventListener:(n,fn)=>winEvents.set(n,fn),setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)},MediaMetadata:class{constructor(data){Object.assign(this,data)}},AbortSignal,console,fetch:async url=>({ok:true,json:async()=>url.includes('/stations')?{stations:catalog}:{announcements:[]}}),selectAnnouncementCandidates:()=>[],announcementRetryDelayMs:()=>1000};
 vm.runInNewContext(code,environment);
 const app=environment.fixture;app.setup();return {app,radio,ann,node,media:environment.navigator.mediaSession,resolve:()=>resolvePlay(),captureResolve:()=>resolvePlay,fire:(n)=>events.get('radio:'+n)?.(),fireAnn:n=>events.get('ann:'+n)?.(),overlay:()=>[overlayLoads,overlayPlays],radioPauses:()=>radioPauses,attached,loadWithSource:()=>loadWithSource,playCalls:()=>playCalls,timers,online:()=>{environment.navigator.onLine=true;winEvents.get('online')?.();},offline:()=>{environment.navigator.onLine=false;winEvents.get('offline')?.();},async catalog(rows){catalog=rows;await app.refreshStationStatus();}};
}
test('pending unpaused radio is not confirmed and cannot start automatic announcements; locale render stays honest',async()=>{
 const f=fixture(),pending=f.app.playRadio();
 assert.equal(f.radio.paused,false);assert.equal(f.radio.readyState,1);
 for(const lang of ['en','ru','tg']){f.app.setLocale(lang);assert.equal(f.node('playerMessage').textContent,f.app.localize('streamBuffering'));assert.equal(f.node('chip').textContent,f.app.localize('streamBuffering'));await f.app.playNextAnnouncement();}
 assert.deepEqual(f.overlay(),[0,0]);assert.equal(f.app.intent(),true);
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
