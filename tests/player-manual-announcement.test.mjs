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
  let writes=0,markup='',control=null,hidden=true;
  const requests=[];
  const list={
    querySelectorAll(selector){assert.equal(selector,'audio');return control?[control]:[];},
    get innerHTML(){return markup;},
    set innerHTML(value){
      if(control)control.attached=false;
      writes++; markup=value;control=/<audio\b/.test(value)?{attached:true,currentTime:0,src:'synthetic',paused:false,loads:0,pause(){this.paused=true;},removeAttribute(name){if(name==='src')this.src='';},load(){this.loads++;}}:null;
    },
  };
  const els={messageList:list,publicAnnouncements:{classList:{add(){hidden=true;},remove(){hidden=false;}}}};
  const ctx={
    $:id=>els[id],stationHint:null,announcementRequestSequence:0,selected:{company_slug:'alpha'},lang:'tg',AbortSignal,
    wantsPlayback:false,announcementSessionStartedAt:null,autoAnnouncementsEnabled:()=>false,
    tx:k=>k,escape:v=>String(v??''),localStorage:{getItem:()=>null},KEY:'fixture',
    playNextAnnouncement(){throw Error('Unexpected automatic playback');},
    fetch(path){return new Promise(resolve=>requests.push([path,rows=>resolve({ok:true,json:async()=>({announcements:rows})})]));},
  };
  const refresh=vm.runInNewContext(source.slice(start,end)+'\nloadAnnouncements',ctx);
  return {refresh,ctx,requests,reply(i,rows){requests[i][1](rows);},view:()=>({writes,markup,control,hidden})};
}
const item={id:'ann',title_tg:'Эълон',title_en:'Announcement',body_tg:'Матни намуна',audio_languages:['tg','en']};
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
  f.ctx.selected={company_slug:'beta'};
  read=f.refresh();
  assert.equal(first.attached,false);
  assert.equal(first.paused,true);assert.equal(first.src,'');assert.equal(first.loads,1);
  assert.equal(f.view().hidden,true);
  assert.match(f.requests[2][0],/company_slug=beta/);
  f.reply(1,[item]); await stale;
  assert.equal(f.view().markup,'');
  f.reply(2,[{...item,id:'new',title_tg:'Бета'}]); await read;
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
