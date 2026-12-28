import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8');
const from=source.indexOf('  let announcementListMarkup');
const start=from===-1?source.indexOf('  async function loadAnnouncements()'):from;
const end=source.indexOf("  $('announcementAudio').addEventListener('ended'",start);
assert.ok(start>=0&&end>start);
function fixture(){
  let writes=0,hidden=true,focus=null;
  const requests=[],cards=[];
  const parts=value=>value.match(/<article\b[\s\S]*?<\/article>/g)||[];
  const retire=card=>{if(card.control)card.control.attached=false;if(focus===card.control)focus=null;};
  const makeCard=markup=>{
    const control=/<audio\b/.test(markup)?{attached:true,currentTime:0,src:'synthetic',paused:false,loads:0,pause(){this.paused=true;},removeAttribute(name){if(name==='src')this.src='';},load(){this.loads++;}}:null;
    return {
      markup,control,
      querySelectorAll(selector){assert.equal(selector,'audio');return control?[control]:[];},
      set outerHTML(value){const i=cards.indexOf(this);assert.ok(i>=0);retire(this);cards[i]=makeCard(value);writes++;},
      remove(){const i=cards.indexOf(this);assert.ok(i>=0);retire(this);cards.splice(i,1);writes++;}
    };
  };
  const list={
    get children(){return cards;},
    querySelectorAll(selector){assert.equal(selector,'audio');return cards.flatMap(card=>card.querySelectorAll(selector));},
    get innerHTML(){return cards.map(card=>card.markup).join('');},
    set innerHTML(value){cards.forEach(retire);cards.splice(0,cards.length,...parts(value).map(makeCard));writes++;},
    insertAdjacentHTML(where,value){assert.equal(where,'beforeend');cards.push(...parts(value).map(makeCard));writes++;}
  };
  const els={messageList:list,publicAnnouncements:{classList:{add(){hidden=true;},remove(){hidden=false;}}}};
  const ctx={
    $:id=>els[id],stationHint:null,announcementRequestSequence:0,selected:{company_slug:'alpha',slug:'alpha-radio'},lang:'tg',AbortSignal,
    wantsPlayback:false,announcementSessionStartedAt:null,autoAnnouncementsEnabled:()=>false,
    tx:k=>k,escape:v=>String(v??''),localStorage:{getItem:()=>null},KEY:'fixture',
    playNextAnnouncement(){throw Error('Unexpected automatic playback');},
    fetch(path){return new Promise(resolve=>requests.push([path,rows=>resolve({ok:true,json:async()=>({announcements:rows})})]));},
  };
  const scopeStart=source.indexOf('  function announcementScope(){'),scopeEnd=source.indexOf('  function announcementEligibleNow(',scopeStart);
  const lifecycle=vm.runInNewContext(source.slice(scopeStart,scopeEnd)+'\n'+source.slice(start,end)+"\n({refresh:loadAnnouncements,retire:typeof retireManualAnnouncementPage==='function'?retireManualAnnouncementPage:null,restore:typeof restoreManualAnnouncementPage==='function'?restoreManualAnnouncementPage:null})",ctx);
  return {...lifecycle,ctx,requests,reply(i,rows){requests[i][1](rows);},focus:control=>{focus=control;},view:()=>({writes,markup:list.innerHTML,control:list.querySelectorAll('audio')[0]||null,hidden,focus,cards:[...cards]})};
}
const item={id:'ann',company_slug:'alpha',title_tg:'Эълон',title_en:'Announcement',body_tg:'Матни намуна',audio_languages:['tg','en']};
test('unchanged manual announcement retains the modeled control and position',async()=>{
  const f=fixture();
  let read=f.refresh(); f.reply(0,[item]); await read;
  const first=f.view().control; first.currentTime=14;
  read=f.refresh(); f.reply(1,[{...item}]); await read;
  assert.equal(f.view().writes,1);
  assert.equal(f.view().control,first);
  assert.equal(first.currentTime,14);
  assert.equal(first.attached,true);
  assert.equal(first.paused,false);assert.equal(first.loads,0);
  f.ctx.lang='en';
  read=f.refresh(); f.reply(2,[item]); await read;
  assert.equal(first.attached,false);
  assert.match(f.view().markup,/ann\/audio\/en/);
  const translated=f.view().control;
  read=f.refresh(); f.reply(3,[]); await read;
  assert.equal(translated.attached,false);
  assert.equal(f.view().hidden,true);
  assert.equal(f.view().markup,'');
});
test('company switch clears old cards before waiting and ignores stale completion',async()=>{
  const f=fixture();
  let read=f.refresh(); f.reply(0,[item]); await read;
  const first=f.view().control;
  const stale=f.refresh();
  f.ctx.selected={company_slug:'beta',slug:'beta-radio'};
  read=f.refresh();
  assert.equal(first.attached,false);
  assert.equal(first.paused,true);assert.equal(first.src,'');assert.equal(first.loads,1);
  assert.equal(f.view().hidden,true);
  assert.match(f.requests[2][0],/company_slug=beta/);
  f.reply(1,[item]); await stale;
  assert.equal(f.view().markup,'');
  f.reply(2,[{...item,id:'new',company_slug:'beta',title_tg:'Бета'}]); await read;
  assert.match(f.view().markup,/Бета/);
  assert.doesNotMatch(f.view().markup,/ann\/audio\//);
  f.ctx.selected=null;
  await f.refresh();
  assert.equal(f.requests.length,3);
  assert.equal(f.view().markup,'');
  assert.equal(f.view().hidden,true);
});

test("linked company feed rejects contradictory company and never uses demo fallback",async()=>{
  const f=fixture();f.ctx.stationHint={company:'alpha',slug:'alpha-fm'};
  let read=f.refresh();f.reply(0,[{...item,id:'safe',company_slug:'alpha'},{...item,id:'wrong',company_slug:'beta',title_tg:'Wrong company'}]);await read;
  assert.match(f.view().markup,/safe\/audio\//);assert.doesNotMatch(f.view().markup,/Wrong company|wrong\/audio\//);
  f.ctx.localStorage={getItem:()=>JSON.stringify({announcements:[{...item,status:'approved',company_id:'x',title_tg:'Wrong demo'}],companies:[{id:'x',slug:'alpha'}]})};
  f.ctx.fetch=async()=>{throw Error('synthetic network outage');};
  await f.refresh();assert.equal(f.view().markup,'');
});

test('cleared linked selection detaches old manual audio synchronously before a new catalog or feed',async()=>{
  const f=fixture();f.ctx.stationHint={company:'alpha',slug:'alpha-radio'};
  let request=f.refresh();f.reply(0,[{...item,company_slug:'alpha'}]);await request;
  const old=f.view().control;
  f.ctx.selected=null;
  request=f.refresh();
  assert.equal(old.paused,true);assert.equal(old.src,'');assert.equal(old.loads,1);assert.equal(old.attached,false);
  assert.equal(f.requests.length,1);await request;
});

test('ordinary company feed shows only explicit current company rows, including auto-play candidates',async()=>{
 const f=fixture();f.ctx.wantsPlayback=true;f.ctx.announcementSessionStartedAt=1;f.ctx.autoAnnouncementsEnabled=()=>true;f.ctx.announcementMixBlocked=false;
 f.ctx.announcementPlayedIds=new Set();f.ctx.announcementQueuedIds=new Set();f.ctx.announcementQueue=[];
 let candidateRows=[];f.ctx.selectAnnouncementCandidates=rows=>{candidateRows=[...rows];return rows.map(a=>({id:a.id}));};
 f.ctx.playNextAnnouncement=()=>{};
 const {company_slug:ignoredScope,...unscoped}=item;
 const read=f.refresh();f.reply(0,[
  {...item,id:'valid',company_slug:'alpha'},
  {...item,id:'foreign',company_slug:'beta',title_tg:'foreign'},
  {...unscoped,id:'missing',title_tg:'missing'},
  {...item,id:'conflicting',company_slug:'alpha',companySlug:'beta',title_tg:'conflicting'},
  {...unscoped,id:'camel-only',companySlug:'alpha',title_tg:'camel-only'},null
 ]);await read;
 assert.deepEqual(candidateRows.map(a=>a.id),['valid']);
 assert.deepEqual(f.ctx.announcementQueue.map(a=>a.id),['valid']);
 assert.match(f.view().markup,/valid\/audio\//);
 assert.doesNotMatch(f.view().markup,/foreign|missing|conflicting|camel-only/);
});
test('ordinary successful foreign-only feed clears stale manual audio without demo fallback',async()=>{
 const f=fixture();let reads=0;f.ctx.localStorage={getItem(){reads++;return JSON.stringify({companies:[{id:'local',slug:'alpha'}],announcements:[{...item,status:'approved',company_id:'local'}]});}};
 let read=f.refresh();f.reply(0,[{...item,company_slug:'alpha'}]);await read;const prior=f.view().control;
 read=f.refresh();f.reply(1,[{...item,company_slug:'beta'}]);await read;
 assert.equal(f.view().markup,'');assert.equal(f.view().hidden,true);
 assert.equal(prior.src,'');assert.equal(prior.paused,true);assert.equal(reads,0);
});
test('demo fallback requires unique local company witness and consistent id/slug aliases',async()=>{
 const f=fixture();f.ctx.fetch=async()=>{throw Error('synthetic outage');};
 const alpha={id:'a',slug:'alpha'},beta={id:'b',slug:'beta'};
 let data={companies:[alpha,beta],announcements:[
   {...item,id:'local',title_tg:'Safe local notice',status:'approved',company_id:'a'},
   {...item,id:'bad-id',title_tg:'bad-id',status:'approved',company_id:'a',companyId:'b'},
   {...item,id:'bad-slug',title_tg:'bad-slug',status:'approved',company_id:'a',company_slug:'beta'},
   {...item,id:'foreign',title_tg:'foreign',status:'approved',company_id:'b'}
 ]};f.ctx.localStorage={getItem:()=>JSON.stringify(data)};
 f.ctx.selected={company_slug:'alpha',company_id:'a',slug:'alpha-radio'};await f.refresh();
 assert.match(f.view().markup,/Safe local notice/);assert.doesNotMatch(f.view().markup,/<audio/);assert.doesNotMatch(f.view().markup,/bad-id|bad-slug|foreign/);
 for(const selected of [{company_slug:'alpha',company_id:'b'},{company_slug:'alpha',company_id:'a',companyId:'b'}]){
  f.ctx.selected={slug:'alpha-radio',...selected};await f.refresh();assert.equal(f.view().markup,'');
 }
 f.ctx.selected={company_slug:'alpha',slug:'alpha-radio'};data={...data,companies:[alpha,{id:'x',slug:'alpha'},beta]};
 await f.refresh();assert.equal(f.view().markup,'');
 data={...data,companies:[alpha,{id:'a',slug:'other'},beta]};
 await f.refresh();assert.equal(f.view().markup,'');
 data={...data,companies:[alpha,beta]};await f.refresh();
 assert.match(f.view().markup,/Safe local notice/);assert.doesNotMatch(f.view().markup,/<audio/);
});

test('unrelated second bulletin change and tail append/remove retain unchanged manual control and focus',async()=>{
 const f=fixture(),other={...item,id:'other',title_tg:'Original second',audio_languages:[]};
 let read=f.refresh();f.reply(0,[item,other]);await read;const first=f.view().control;first.currentTime=12;f.focus(first);
 for(const [i,rows] of [[1,[item,{...other,title_tg:'Updated second'}]],[2,[item,other,{...other,id:'tail'}]],[3,[item]]]){
  read=f.refresh();f.reply(i,rows);await read;
  assert.equal(f.view().control,first);assert.equal(f.view().focus,first);assert.equal(first.currentTime,12);
  assert.equal(first.attached,true);assert.equal(first.src,'synthetic');assert.equal(first.paused,false);assert.equal(first.loads,0);
 }
});
test('changed, expired, reordered and duplicate manual evidence stops old audio before replacement',async()=>{
 const f=fixture(),other={...item,id:'other',title_tg:'Other',audio_languages:[]};
 let read=f.refresh();f.reply(0,[item,other]);await read;
 const assertRetired=old=>{assert.equal(old.attached,false);assert.equal(old.src,'');assert.equal(old.paused,true);assert.equal(old.loads,1);};
 let prior=f.view().control;
 read=f.refresh();f.reply(1,[{...item,title_tg:'Changed'},other]);await read;assertRetired(prior);
 prior=f.view().control;
 read=f.refresh();f.reply(2,[{...item,title_tg:'Changed',published_at:'2026-12-26T00:00:00.000Z'},other]);await read;assertRetired(prior);
 prior=f.view().control;
 read=f.refresh();f.reply(3,[other,{...item,title_tg:'Changed',published_at:'2026-12-26T00:00:00.000Z'}]);await read;assertRetired(prior);
 prior=f.view().control;
 read=f.refresh();f.reply(4,[item,item]);await read;assertRetired(prior);assert.equal(f.view().control,null);
 read=f.refresh();f.reply(5,[item]);await read;prior=f.view().control;
 read=f.refresh();f.reply(6,[{...item,expires_at:'2000-01-01T00:00:00.000Z'}]);await read;assertRetired(prior);assert.equal(f.view().control,null);assert.equal(f.view().hidden,true);
});
test('same company different station or language clears controls immediately and rejects old response',async()=>{
 const f=fixture();let read=f.refresh();f.reply(0,[item]);await read;const old=f.view().control;
 const stale=f.refresh();f.ctx.selected={company_slug:'alpha',slug:'other-radio'};
 read=f.refresh();assert.equal(old.attached,false);assert.equal(old.paused,true);assert.equal(old.src,'');
 f.reply(1,[item]);await stale;assert.equal(f.view().markup,'');
 f.reply(2,[item]);await read;const second=f.view().control;assert.notEqual(second,old);
 f.ctx.lang='en';read=f.refresh();assert.equal(second.attached,false);assert.equal(second.src,'');
 f.reply(3,[item]);await read;assert.match(f.view().markup,/ann\/audio\/en/);
});

test('explicit scheduled or invalid UTC deadline does not create manual audio',async()=>{
 const f=fixture();
 let read=f.refresh();f.reply(0,[item]);await read;const first=f.view().control;
 read=f.refresh();f.reply(1,[{...item,scheduled_at:'2099-01-01T00:00:00.000Z'}]);await read;
 assert.equal(first.src,'');assert.equal(first.paused,true);assert.equal(f.view().control,null);
 for(const expires_at of ['not-a-date','2099-02-30T00:00:00.000Z']){
  read=f.refresh();f.reply(f.requests.length-1,[{...item,expires_at}]);await read;
  assert.equal(f.view().control,null);assert.equal(f.view().hidden,true);
 }
});

test('company-ID evidence loss changes exact manual scope even when company and station slugs match',async()=>{
 const f=fixture();f.ctx.selected={company_slug:'alpha',slug:'alpha-radio',company_id:'local'};
 let read=f.refresh();f.reply(0,[item]);await read;const old=f.view().control;
 const stale=f.refresh();
 f.ctx.selected={company_slug:'alpha',slug:'alpha-radio'};
 read=f.refresh();assert.equal(old.attached,false);assert.equal(old.paused,true);assert.equal(old.src,'');
 f.reply(1,[item]);await stale;assert.equal(f.view().markup,'');
 f.reply(2,[item]);await read;assert.notEqual(f.view().control,old);
});

test('coherent explicit remote company-ID evidence is required, exact omission remains compatible',async()=>{
 const f=fixture();f.ctx.selected={company_slug:'alpha',company_id:'current',slug:'alpha-radio'};
 let read=f.refresh();f.reply(0,[{...item,id:'omitted'},{...item,id:'exact',company_id:'current',companyId:'current'},
  {...item,id:'wrong',company_id:'foreign'},{...item,id:'conflict',company_id:'current',companyId:'foreign'},
  {...item,id:'invalid',company_id:null}]);await read;
 assert.match(f.view().markup,/omitted\/audio/);assert.match(f.view().markup,/exact\/audio/);
 assert.doesNotMatch(f.view().markup,/wrong\/audio|conflict\/audio|invalid\/audio/);
 f.ctx.selected={company_slug:'alpha',slug:'alpha-radio'};
 read=f.refresh();f.reply(1,[{...item,company_id:'first'}]);await read;const old=f.view().control;
 read=f.refresh();f.reply(2,[{...item,company_id:'second'}]);await read;
 assert.equal(old.attached,false);assert.equal(old.src,'');assert.equal(old.paused,true);
 assert.notEqual(f.view().control,old);
});
test('pagehide retires manual controls and stale fetch; pageshow fetches idle manual list only',async()=>{
 const f=fixture();let read=f.refresh();f.reply(0,[item]);await read;const old=f.view().control;
 const stale=f.refresh();f.retire();assert.equal(old.src,'');assert.equal(old.paused,true);assert.equal(old.attached,false);
 await f.refresh();assert.equal(f.requests.length,2);
 f.ctx.wantsPlayback=true;f.ctx.announcementSessionStartedAt=1;f.ctx.autoAnnouncementsEnabled=()=>true;f.ctx.announcementMixBlocked=false;
 f.ctx.selectAnnouncementCandidates=()=>{throw Error('Restoration must not queue automatic playback');};
 read=f.restore();assert.equal(f.requests.length,3);assert.equal(f.restore(),undefined);
 f.reply(1,[item]);await stale;assert.equal(f.view().markup,'');
 f.reply(2,[item]);await read;assert.match(f.view().markup,/ann\/audio/);assert.notEqual(f.view().control,old);
});

test('manual-only witness feed refresh does not enqueue, consume or start automatic audio',async()=>{
 const f=fixture();f.ctx.wantsPlayback=true;f.ctx.announcementSessionStartedAt=1;
 f.ctx.autoAnnouncementsEnabled=()=>true;f.ctx.announcementMixBlocked=false;
 const queue=[{id:'existing'}],queued=new Set(['existing']),played=new Set(['previous']);
 f.ctx.announcementQueue=queue;f.ctx.announcementQueuedIds=queued;f.ctx.announcementPlayedIds=played;
 f.ctx.selectAnnouncementCandidates=()=>{throw Error('Manual-only scope refresh must not enqueue');};
 const read=f.refresh(true);f.reply(0,[item]);await read;
 assert.match(f.view().markup,/ann\/audio/);
 assert.deepEqual(queue,[{id:'existing'}]);assert.deepEqual([...queued],['existing']);assert.deepEqual([...played],['previous']);
});
