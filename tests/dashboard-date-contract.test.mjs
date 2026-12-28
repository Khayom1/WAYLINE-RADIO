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
 const ctx={URL,Date:Clock,remote:null,t:{...metadata,license_expires_at:expiry}};
 return vm.runInNewContext(rightsCode+'\nrights(t)',ctx);
}
test('ordinary and inclusive date-only rights, exact UTC midnight form, impossible values fail closed',()=>{
 for(const date of ['2027-01-01','2027-01-05','2027-01-05T00:00:00.000Z','2028-02-29',null,''])assert.equal(rights(date),'',String(date));
 for(const date of ['2026-12-31','2027-02-29','2027-01-05T05:00:00.000Z','2027-02-30','2027-13-01','not-date','0000-01-01','2027-01-05T00:00:00Z\n',false])assert.notEqual(rights(date),'',String(date));
});
function fixture(raw, {scope='tenant-a',role='editor',loaded='tenant-a',remote=true,change,pending=false,incomplete=false,expiry=null,scheduled=null,version='9',action='schedule',reply=null,refreshOK=true,witness=true}={}){
 let company=scope,actionEpoch=7,currentRoleValue=remote?role:'local_admin',connection=remote?{token:'fixture'}:null,loadedId=loaded;
 const item={id:'fixture',company_id:'tenant-a',companyId:'tenant-a',status:'draft',row_version:version,expires_at:expiry,scheduled_at:scheduled,title_tg:'т',body_tg:'т',title_ru:'р',body_ru:'р',title_en:'e',body_en:'e'};
 if(incomplete)item.body_en='';
 const state={announcements:[item]},calls=[],messages=[];
 let release,reject,sequence=4,prompts=0;
 let reviewWitness=witness?{sequence,rows:state.announcements,ticket:{connection,company,epoch:actionEpoch,role:currentRoleValue}}:null;
 const wait=new Promise((r,j)=>{release=r;reject=j;});wait.catch(()=>{});
 const ctx={Date:Clock,state,selectedCompany:()=>company,currentRole:()=>currentRoleValue,canEdit:()=>!connection||currentRoleValue!=='viewer',
  get remote(){return connection;},get adminScopeEpoch(){return actionEpoch;},get loadedRemoteCompanyId(){return loadedId;},tr:k=>k,
  prompt(){prompts++;change?.({setCompany:x=>{company=x;},setRole:x=>{currentRoleValue=x;},setEpoch:()=>actionEpoch++,replace:()=>state.announcements=[{...item}],setVersion:()=>item.row_version='10',setExpiry:()=>item.expires_at='2027-01-05T03:00:00Z',setScheduled:()=>item.scheduled_at='2027-01-05T02:00:00Z'});return raw;},
  api(path,method,payload){calls.push({path,method,payload});return pending?wait:Promise.resolve({});},
  apiBase:()=>'',AbortSignal, get remoteRefreshSequence(){return sequence;},get announcementReviewWitness(){return reviewWitness;},get announcementReviewPendingSequence(){return null;},remoteScopeCurrent:t=>t?.connection===connection&&t.company===company&&t.epoch===actionEpoch&&t.role===currentRoleValue,
  fetch(path,options){const payload=JSON.parse(options.body);calls.push({path,method:options.method,payload,cache:options.cache,redirect:options.redirect,company:options.headers['x-company-id']});
   const exact={announcement:{...item,...payload,row_version:'10'}};const response={status:200,redirected:false,json:async()=>exact};return pending?wait:Promise.resolve(reply?reply(response,exact):response);},
  accessDenied(){calls.push({denied:true});},refreshRemote(){calls.push({refresh:true});if(refreshOK){sequence++;state.announcements=state.announcements.map(a=>({...a}));reviewWitness={sequence,rows:state.announcements,ticket:{connection,company,epoch:actionEpoch,role:currentRoleValue}};}return Promise.resolve(refreshOK);},save(){calls.push({save:true});},toast(msg){messages.push(msg);}

 };
 const code=action==='expiry'?slice(source.includes('const announcementExpiryBarriers=')?'const announcementExpiryBarriers=':'async function setAnnouncementExpiry(', 'let activeAnnouncementApproval='):scheduleCode;
 const fn=vm.runInNewContext(rightsCode+code+'\n'+(action==='expiry'?'setAnnouncementExpiry':'scheduleAnnouncement'),ctx);
 return {run:()=>fn('fixture'),calls,messages,item,release,reject,get prompts(){return prompts;},move:()=>{company='tenant-b';actionEpoch++;}};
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

// Exercise the exact mutation entry point, not a replacement parser.
test('expiry editor refuses calendar normalization, 24:00 and offsets beyond ISO bounds',async()=>{
 for(const remote of [false,true])for(const raw of ['2027-02-30T12:00:00Z','2027-02-29T00:00:00Z','2027-01-05T24:00:00Z','2027-01-05T08:00:00+15:00','2027-01-05T08:00:00+14:01','2027-01-05T08:00:00.0001Z','9999-12-31T23:00-14:00']){
  const f=fixture(raw,{remote,action:'expiry'});await f.run();assert.equal(f.calls.length,0,raw);assert.deepEqual(f.messages,['invalidExpiry']);
 }
});
test('expiry editor sends exact unambiguous UTC and scoped version; blank clears',async()=>{
 for(const remote of [false,true])for(const [raw,expected] of [['2028-02-29T08:00:00+05:00','2028-02-29T03:00:00.000Z'],['2027-01-05T08:00+05:00','2027-01-05T03:00:00.000Z'],['',null]]){
  const f=fixture(raw,{remote,action:'expiry'});await f.run();assert.equal(f.calls.length,remote?2:1);if(remote){assert.equal(f.calls[0].payload.expires_at,expected);assert.equal(f.calls[0].payload.row_version,'9');}else assert.equal(f.item.expires_at,expected);
 }
});
test('expiry editor cannot save at publication, invalid current schedule, or with revoked identity',async()=>{
 for(const options of [{scheduled:'2027-01-05T03:00:00Z'},{scheduled:'2027-02-30T00:00:00Z'},{role:'viewer'},{role:'unknown'},{scope:'tenant-b'},{loaded:'tenant-b'},{version:''},{change:f=>f.setEpoch()},{change:f=>f.setVersion()},{change:f=>f.setExpiry()},{change:f=>f.setScheduled()},{change:f=>f.setRole('viewer')},{change:f=>f.replace()}]){
  const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',...options});await f.run();assert.equal(f.calls.length,0,JSON.stringify(options));
 }
});
test('expiry editor never refreshes or reports a late response in a replacement company',async()=>{
 for(const reject of [false,true]){const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',pending:true}),running=f.run();assert.equal(f.calls.length,1);f.move();if(reject)f.reject(Object.assign(new Error('conflict'),{status:409}));else f.release({});await running;assert.equal(f.calls.length,1);assert.equal(f.messages.length,0);}
});

test('expiry editor refreshes same-scope conflict and preserves ordinary cancellation',async()=>{
 const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',pending:true}),running=f.run();f.release({status:409,redirected:false,json:async()=>({})});await running;assert.equal(f.calls.length,2);assert.equal(f.messages[0],'expiryReview');
 for(const remote of [false,true]){const cancelled=fixture(null,{action:'expiry',remote});await cancelled.run();assert.equal(cancelled.calls.length,0);assert.equal(cancelled.messages.length,0);}
});

test('expiry editor only calls an exact 200 receipt saved, distinguishes refresh failure',async()=>{
 for(const reply of [(r)=>({...r,status:202}),(r)=>({...r,status:206}),(r)=>({...r,redirected:true}),(r)=>({...r,json:async()=>({})}),(r)=>({...r,json:async()=>{throw Error('malformed')}}), (r,p)=>({...r,json:async()=>({announcement:{...p.announcement,company_id:'other'}})}),(r,p)=>({...r,json:async()=>({announcement:{...p.announcement,row_version:'9'}})}),(r,p)=>({...r,json:async()=>({announcement:{...p.announcement,expires_at:null}})})]){
  const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',reply});await f.run();assert.equal(f.calls.length,1);assert.equal(f.messages.at(-1),'expiryUnknown');assert.equal(f.calls[0].cache,'no-store');assert.equal(f.calls[0].redirect,'error');
 }
 const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',refreshOK:false});await f.run();assert.equal(f.calls.length,2);assert.equal(f.messages.at(-1),'expirySavedRefresh');
});
test('unknown write recovery is a read-only click, no automatic resubmit or new prompt',async()=>{
 const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',reply:r=>({...r,status:202})});await f.run();assert.equal(f.calls.length,1);await f.run();assert.equal(f.calls.length,2);assert.deepEqual(f.calls[1],{refresh:true});assert.equal(f.prompts,1);assert.equal(f.messages.at(-1),'expiryReview');
});
test('missing read witness cannot grant mutation; reload-only',async()=>{
 const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',witness:false});await f.run();assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0],{refresh:true});assert.equal(f.prompts,0);
});

test('one in-flight expiry may not replay; a confirmed write cannot be followed by a contradictory old revision',async()=>{
 const f=fixture('2027-01-05T08:00+05:00',{action:'expiry',pending:true}),running=f.run();await f.run();assert.equal(f.calls.length,1);assert.equal(f.prompts,1);f.release({status:200,redirected:false,json:async()=>({announcement:{id:'fixture',company_id:'tenant-a',status:'draft',row_version:'10',expires_at:'2027-01-05T03:00:00.000Z'}})});await running;assert.equal(f.messages.at(-1),'expiryUpdated');
 await f.run();assert.equal(f.calls.length,3);assert.deepEqual(f.calls.at(-1),{refresh:true});assert.equal(f.prompts,1);
});
