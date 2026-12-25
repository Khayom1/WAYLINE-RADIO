import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const rightsCode=slice('function isHttpsUrl(', 'function apiBase(');
const scheduleCode=slice('async function scheduleAnnouncement(', 'async function cancelAnnouncement(');
process.env.TZ='Asia/Dushanbe';
const epoch=Date.parse('2027-01-01T00:00:00Z');
class Clock extends Date { constructor(...args){super(...(args.length?args:[epoch]));}static now(){return epoch;} }
const metadata={license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'Synthetic',license_proof_url:'https://fixture.invalid/proof',rights_holder:'Synthetic',audio_file_path:'uploads/11111111-1111-4111-8111-111111111111.mp3'};
function rights(expiry){
 const ctx={URL,Date:Clock,t:{...metadata,license_expires_at:expiry}};
 return vm.runInNewContext(rightsCode+'\nrights(t)',ctx);
}
test('ordinary and inclusive date-only rights, exact UTC midnight form, impossible values fail closed',()=>{
 for(const date of ['2027-01-01','2027-01-05','2027-01-05T00:00:00.000Z','2028-02-29',null,''])assert.equal(rights(date),'',String(date));
 for(const date of ['2026-12-31','2027-02-29','2027-01-05T05:00:00.000Z','2027-02-30','2027-13-01','not-date','0000-01-01','2027-01-05T00:00:00Z\n',false])assert.notEqual(rights(date),'',String(date));
});
function fixture(raw, {scope='tenant-a',role='editor',loaded='tenant-a',remote=true,change,pending=false,incomplete=false,expiry=null}={}){
 let company=scope,actionEpoch=7,currentRoleValue=remote?role:'local_admin',connection=remote?{token:'fixture'}:null,loadedId=loaded;
 const item={id:'fixture',companyId:'tenant-a',status:'draft',row_version:'9',expires_at:expiry,title_tg:'т',body_tg:'т',title_ru:'р',body_ru:'р',title_en:'e',body_en:'e'};
 if(incomplete)item.body_en='';
 const state={announcements:[item]},calls=[],messages=[];
 let release,reject;
 const wait=new Promise((r,j)=>{release=r;reject=j;});wait.catch(()=>{});
 const ctx={Date:Clock,state,selectedCompany:()=>company,currentRole:()=>currentRoleValue,canEdit:()=>!connection||currentRoleValue!=='viewer',
  get remote(){return connection;},get adminScopeEpoch(){return actionEpoch;},get loadedRemoteCompanyId(){return loadedId;},tr:k=>k,
  prompt(){change?.({setCompany:x=>{company=x;},setRole:x=>{currentRoleValue=x;},setEpoch:()=>actionEpoch++,replace:()=>state.announcements=[{...item}],setVersion:()=>item.row_version='10',setExpiry:()=>item.expires_at='2027-01-05T03:00:00Z'});return raw;},
  api(path,method,payload){calls.push({path,method,payload});return pending?wait:Promise.resolve({});},refreshRemote(){calls.push({refresh:true});return Promise.resolve(true);},save(){calls.push({save:true});},toast(msg){messages.push(msg);}
 };
 const fn=vm.runInNewContext(rightsCode+scheduleCode+'\nscheduleAnnouncement',ctx);
 return {run:()=>fn('fixture'),calls,messages,item,release,reject,move:()=>{company='tenant-b';actionEpoch++;}};
}
test('future Dushanbe local time becomes exact UTC with captured version',async()=>{
 const f=fixture('2027-01-05T08:00');await f.run();
 assert.equal(f.calls.length,2);assert.equal(f.calls[0].payload.scheduled_at,'2027-01-05T03:00:00.000Z');
 assert.equal(f.calls[0].payload.row_version,'9');assert.equal(f.calls[0].method,'PATCH');
});
test('invalid, impossible, past, canceled, incomplete and non-authorized actions write nothing',async()=>{
 for(const raw of ['2027-02-30T08:00','2027-01-05T25:00','2026-01-01T08:00','junk',null]){
  const f=fixture(raw);await f.run();assert.equal(f.calls.length,0,String(raw));
 }
 for(const options of [{role:'viewer'},{role:'unknown'},{loaded:'tenant-b'},{scope:'tenant-b'},{incomplete:true}]){
  const f=fixture('2027-01-05T08:00',options);await f.run();assert.equal(f.calls.length,0,JSON.stringify(options));
 }
});
test('scope, revision or row identity change during prompt prevents scheduling',async()=>{
 for(const change of [f=>f.setCompany('tenant-b'),f=>f.setRole('viewer'),f=>f.setEpoch(),f=>f.setVersion(),f=>f.setExpiry(),f=>f.replace()]){
  const f=fixture('2027-01-05T08:00',{change});await f.run();assert.equal(f.calls.length,0);
 }
});
test('late response cannot refresh or toast in another company',async()=>{
 const f=fixture('2027-01-05T08:00',{pending:true}),running=f.run();assert.equal(f.calls.length,1);
 f.move();f.release({});await running;assert.equal(f.calls.length,1);assert.equal(f.messages.length,0);
});
test('same-scope 409 refreshes; stale 409 does not',async()=>{
 for(const stale of [false,true]){
  const f=fixture('2027-01-05T08:00',{pending:true}),running=f.run();if(stale)f.move();
  f.reject(Object.assign(new Error('conflict'),{status:409}));await running;assert.equal(f.calls.length,stale?1:2);
 }
});

test('DST gap and fold are rejected rather than silently normalized or choosing one occurrence',async()=>{
 const previous=process.env.TZ;process.env.TZ='America/New_York';
 try{
  for(const local of ['2027-03-14T02:30','2027-11-07T01:30']){
   const f=fixture(local);await f.run();assert.equal(f.calls.length,0);
  }
  const f=fixture('2027-11-07T03:30');await f.run();assert.equal(f.calls[0].payload.scheduled_at,'2027-11-07T08:30:00.000Z');
 }finally{process.env.TZ=previous;}
});
test('local demo valid schedule saves only the selected company and never invokes API',async()=>{
 const f=fixture('2027-01-05T08:00',{remote:false});await f.run();
 assert.deepEqual(f.calls,[{save:true}]);assert.equal(f.item.scheduled_at,'2027-01-05T03:00:00.000Z');
});

test('expiry must be exact, valid and strictly later than scheduled publication in local and remote mode',async()=>{
 for(const remote of [false,true]){
  for(const expiry of ['2027-01-05T02:59:59Z','2027-01-05T03:00:00Z','2027-02-30T00:00:00Z','2027-01-05T08:01:00+15:00','invalid']){
   const f=fixture('2027-01-05T08:00',{remote,expiry});await f.run();assert.equal(f.calls.length,0,expiry);assert.deepEqual(f.messages,['scheduleExpiry']);
  }
  const valid=fixture('2027-01-05T08:00',{remote,expiry:'2027-01-05T08:01:00+05:00'});await valid.run();assert.equal(valid.calls.length,remote?2:1);
 }
});
