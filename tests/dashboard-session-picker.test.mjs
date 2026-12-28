import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const fn=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
function fixture({connected=true,actual=true}={}){
 let company='a',events=[],requests=[],writes=[],toasts=[],renders=0,clears=0;
 const node=id=>({id,value:id==='companySelect'?'a':'synthetic',textContent:'',dataset:{},files:[],handlers:{},classList:{add(){},remove(){},contains(){return false}},close(){this.closed=true},click(){this.clicked=(this.clicked||0)+1},cloneNode(){return node(id)},replaceWith(next){nodes.set(id,next)},addEventListener(n,f){this.handlers[n]=f}});
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)};
 const old={token:'synthetic-A',companies:[{id:'a',name:'Private A',role:'company_admin'}],user:{role:'platform_admin'}};
 const local=()=>({companies:[{id:'demo',name:'Demo'}],stations:[],tracks:[],sources:[],items:[],announcements:[],analytics:null,members:[],invitations:[],auditLogs:[],auditOffset:0,auditHasMore:false});
 const remoteState=()=>({...local(),companies:[{id:'a',name:'Private A'}],members:[{id:'secret member'}],invitations:[{id:'secret invite'}],auditLogs:[{id:'secret audit'}],auditOffset:1,auditHasMore:true});
 const queue=(path,opts)=>new Promise((resolve,reject)=>requests.push({path,opts,resolve,reject}));
 const ctx={remote:connected?old:null,state:connected?remoteState():local(),loadedRemoteCompanyId:connected?'a':'',remoteRefreshSequence:0,analyticsDays:7,SESSION:'synthetic-session',
  selectedCompany:()=>company,fetch:queue,apiBase:()=>'',AbortSignal,$,setOptions(){},updateModeLabels(){},renderStations(){},renderOverview(){},renderCompanies(){},renderSources(){},renderActivity(){},renderTeam(){},render(){renders++},loadLocal:local,
  storageSet:(...args)=>writes.push(args),storageRemove:()=>{clears++},tr:x=>x,toast:x=>toasts.push(x),prompt:()=> 'Synthetic company',save(){},Date};
 const decl=source.split('\n').filter(l=>l.startsWith('function currentRole()')||l.startsWith('function canManageMembers()')||l.startsWith('function validRemoteSession(')).join('\n');
 const helpers=fn('let adminScopeEpoch=','const companyName=');
 vm.createContext(ctx);vm.runInContext(decl+'\n'+helpers+'\n'+(actual?fn('async function api(path','function setOptions('):fn('async function connect(email,password)','function setOptions('))+'\n'+fn('async function addCompany()','let activeTrackCreate=')+'\n'+source.split('\n').filter(x=>x.includes("apiLoginCancel').addEventListener")||x.includes("apiLoginDialog').addEventListener('click'")||x.includes("apiLoginDialog').addEventListener('cancel'")).join('\n')+'\n'+(source.includes('function uploadScopeCurrent(')?fn('function uploadScopeCurrent(','function openLoginDialog()'):source.split('\n').filter(x=>x.includes("trackAudioFile').addEventListener('change'")).join('\n')),ctx);
 const response=(payload,status=200)=>({ok:status>=200&&status<300,status,redirected:false,json:async()=>payload});
 const resolve=(i,p,status)=>requests[i].resolve(response(p,status));
 const replace=()=>{ctx.remote={token:'synthetic-B',companies:[{id:'a',name:'Viewer B',role:'viewer'}],user:{role:'user'}};ctx.state=local();ctx.loadedRemoteCompanyId='a'};
 const switchTo=v=>{company=v;ctx.invalidateAdminScope();ctx.remoteRefreshSequence++};
 return {ctx,nodes,$,requests,writes,toasts,resolve,replace,switchTo,clears:()=>clears,renderCount:()=>renders,old};
}
const flush=()=>new Promise(setImmediate);
test('add company late POST cannot fetch company list using replacement viewer session',async()=>{
 const f=fixture(),p=f.ctx.addCompany();assert.equal(f.requests.length,1);f.replace();f.resolve(0,{ok:true});await p;
 assert.equal(f.requests.length,1);assert.equal(f.ctx.remote.companies[0].name,'Viewer B');assert.deepEqual(f.toasts,[]);
});
test('add company late GET company metadata cannot overwrite replacement viewer or A-B-A',async()=>{
 for(const change of ['replace','switch']){
  const f=fixture(),p=f.ctx.addCompany();f.resolve(0,{ok:true});await flush();assert.equal(f.requests.length,2);
  if(change==='replace')f.replace();else{f.switchTo('b');f.switchTo('a');}
  f.resolve(1,{companies:[{id:'private-other',name:'Private old result'}]});await p;
  assert.equal(f.ctx.remote.companies[0].id,'a');assert.equal(f.requests.length,2);assert.deepEqual(f.toasts,[]);
 }
});
test('current ordinary platform create performs one POST one list GET and refresh; viewer denied before prompt/API',async()=>{
 const f=fixture(),p=f.ctx.addCompany();f.resolve(0,{ok:true});await flush();f.resolve(1,{companies:[{id:'a',name:'Private A',role:'company_admin'},{id:'new',name:'New company',role:'company_admin'}]});await flush();
 assert.equal(f.requests.length,11);for(let i=2;i<f.requests.length;i++)f.resolve(i,f.requests[i].path.endsWith('/admin/announcements')?{announcements:[]}:f.requests[i].path.endsWith('/admin/information')?{items:[]}:f.requests[i].path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:f.requests[i].path.endsWith('/admin/members')?{members:[]}:f.requests[i].path.endsWith('/admin/invitations')?{invitations:[]}:{});await p;assert.equal(f.ctx.remote.companies.length,2);assert.ok(f.toasts.includes('Company created'));
 const g=fixture();g.replace();await g.ctx.addCompany();assert.equal(g.requests.length,0);
});
test('explicit Cancel button, backdrop, and native Escape each invalidate in-flight login response',async()=>{
 for(const action of ['button','backdrop','escape']){
  const f=fixture({connected:false}),p=f.ctx.connect('test@example.invalid','synthetic');
  const dialog=f.$('apiLoginDialog');
  if(action==='button')f.$('apiLoginCancel').handlers.click();else if(action==='backdrop')dialog.handlers.click({target:dialog});
  else{let prevented=false;dialog.handlers.cancel({preventDefault(){prevented=true}});assert.equal(prevented,true);}
  f.resolve(0,{token:'synthetic-late',user:{role:'user'},companies:[{id:'a',role:'company_admin'}]});await p;
  assert.equal(f.ctx.remote,null);assert.equal(f.writes.length,0);assert.equal(f.$('apiLoginPassword').value,'');assert.equal(dialog.closed,true);
 }
});
test('cancel after login response but before refresh revokes tentative connection and stale results',async()=>{
 const f=fixture({connected:false}),p=f.ctx.connect('test@example.invalid','synthetic');f.resolve(0,{token:'synthetic-login',user:{role:'user'},companies:[{id:'a',role:'company_admin',name:'Private'}]});await flush();
 assert.equal(f.requests.length,10);assert.ok(f.ctx.remote);f.$('apiLoginCancel').handlers.click();
 for(let i=1;i<f.requests.length;i++)f.resolve(i,{members:[{id:'old'}],events:[{id:'old-event'}]});await p;
 assert.equal(f.ctx.remote,null);assert.equal(f.clears(),1);assert.equal(f.ctx.state.members.length,0);assert.equal(f.ctx.state.auditLogs.length,0);assert.equal(f.toasts.includes('loginConnected'),false);
});
test('exact current 403 refresh invalidates role, clears private rows, no automatic retry',async()=>{
 const f=fixture(),p=f.ctx.refreshRemote();assert.equal(f.requests.length,9);
 f.resolve(6,{error:'synthetic access denied'},403);await flush();
 for(let i=0;i<f.requests.length;i++)if(i!==6)f.resolve(i,{members:[{id:'private late'}]});
 assert.equal(await p,false);assert.equal(f.ctx.remote,null);assert.equal(f.ctx.state.members.length,0);assert.equal(f.ctx.state.invitations.length,0);assert.equal(f.ctx.state.auditLogs.length,0);assert.equal(f.clears(),1);assert.equal(f.requests.length,9);assert.ok(f.toasts.some(x=>x.includes('Reconnect')));
});
test('late 403 of replaced session cannot disconnect new account or erase new state',async()=>{
 const f=fixture(),p=f.ctx.api('/api/v1/admin/members');f.replace();f.resolve(0,{error:'old denied'},403);
 await assert.rejects(p,/no longer current/);assert.equal(f.ctx.remote.token,'synthetic-B');assert.equal(f.clears(),0);assert.deepEqual(f.toasts,[]);
});
test('ordinary successful login closes dialog without invalidating its validated session',async()=>{
 const f=fixture({connected:false}),p=f.ctx.connect('test@example.invalid','synthetic');f.resolve(0,{token:'synthetic-login',user:{role:'user'},companies:[{id:'a',role:'company_admin',name:'Private'}]});await flush();
 for(let i=1;i<f.requests.length;i++)f.resolve(i,f.requests[i].path.endsWith('/admin/announcements')?{announcements:[]}:f.requests[i].path.endsWith('/admin/information')?{items:[]}:f.requests[i].path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:f.requests[i].path.endsWith('/admin/members')?{members:[]}:f.requests[i].path.endsWith('/admin/invitations')?{invitations:[]}:{});await p;
 assert.equal(f.ctx.remote.token,'synthetic-login');assert.equal(f.clears(),0);assert.equal(f.$('apiLoginDialog').closed,true);assert.ok(f.toasts.includes('loginConnected'));
});

const loginData=token=>({token,user:{role:'user'},companies:[{id:'a',role:'company_admin',name:'Synthetic'}]});
test('superseding tentative A, failing B, then late A never stores A or leaves remote active',async()=>{
 const f=fixture({connected:false}),a=f.ctx.connect('a@example.invalid','synthetic-A');
 f.resolve(0,loginData('synthetic-A'));await flush();
 assert.equal(f.writes.length,0);assert.equal(f.requests.length,10);
 const b=f.ctx.connect('b@example.invalid','synthetic-B');assert.equal(f.ctx.remote,null);assert.ok(f.clears()>=1);
 f.resolve(10,{error:'synthetic failure'},401);await b;
 f.$('apiLoginCancel').handlers.click();
 for(let i=1;i<10;i++)f.resolve(i,{members:[{id:'old'}]});await a;
 assert.equal(f.ctx.remote,null);assert.equal(f.writes.length,0);assert.equal(f.ctx.state.members.length,0);
});
test('superseding A with B successful persists only B, stale A response never restores A',async()=>{
 const f=fixture({connected:false}),a=f.ctx.connect('a@example.invalid','synthetic-A');
 f.resolve(0,loginData('synthetic-A'));await flush();
 const b=f.ctx.connect('b@example.invalid','synthetic-B');f.resolve(10,loginData('synthetic-B'));await flush();
 assert.equal(f.requests.length,20); assert.equal(f.writes.length,0);
 for(let i=11;i<20;i++)f.resolve(i,f.requests[i].path.endsWith('/admin/announcements')?{announcements:[]}:f.requests[i].path.endsWith('/admin/information')?{items:[]}:f.requests[i].path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:f.requests[i].path.endsWith('/admin/members')?{members:[]}:f.requests[i].path.endsWith('/admin/invitations')?{invitations:[]}:{});await b;
 for(let i=1;i<10;i++)f.resolve(i,{members:[{id:'old'}]});await a;
 assert.equal(f.ctx.remote.token,'synthetic-B');assert.equal(f.writes.length,1);assert.equal(JSON.parse(f.writes[0][2]).token,'synthetic-B');
});
test('changed company during tentative refresh discards unvalidated token',async()=>{
 const f=fixture({connected:false}),a=f.ctx.connect('a@example.invalid','synthetic-A');
 f.resolve(0,loginData('synthetic-A'));await flush();f.switchTo('b');
 for(let i=1;i<10;i++)f.resolve(i,f.requests[i].path.endsWith('/admin/announcements')?{announcements:[]}:f.requests[i].path.endsWith('/admin/information')?{items:[]}:f.requests[i].path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:f.requests[i].path.endsWith('/admin/members')?{members:[]}:f.requests[i].path.endsWith('/admin/invitations')?{invitations:[]}:{});await a;
 assert.equal(f.ctx.remote,null);assert.equal(f.writes.length,0);
});
function pick(f){
 f.ctx.state.tracks=[{id:'track-a',companyId:'a'}]; const picker=f.$('trackAudioFile');
 if(f.ctx.beginTrackAudioUpload){f.ctx.beginTrackAudioUpload('track-a');return f.$('trackAudioFile');}else picker.dataset.trackId='track-a';
 return picker;
}
function change(picker){picker.files=[{name:'inert.fixture',type:'application/octet-stream'}];picker.value='synthetic';return picker.handlers.change({target:picker});}
test('picker bound to exact original company/session/role prevents stale file POST',async()=>{
 for(const mode of ['replace','switch','back','downgrade','disconnect','removed']) {
  const f=fixture(),picker=pick(f);
  if(mode==='replace')f.replace();
  if(mode==='switch'||mode==='back'){f.switchTo('b');if(mode==='back')f.switchTo('a');}
  if(mode==='downgrade'){f.ctx.remote.user.role='user';f.ctx.remote.companies[0].role='viewer';}
  if(mode==='disconnect')f.ctx.disconnect(false);
  if(mode==='removed')f.ctx.state.tracks=[];
  // Old source starts a fake fetch; settle it to expose the regression rather than hang.
  const p=change(picker);if(f.requests.length)f.resolve(0,{error:'synthetic blocked'},400);await p;
  assert.equal(f.requests.length,0,mode);assert.equal(picker.value,'');
 }
});
test('current 403 audio response clears protected session, no refresh or retry',async()=>{
 const f=fixture(),picker=pick(f),p=change(picker);assert.equal(f.requests.length,1);
 assert.equal(f.requests[0].opts.headers['x-company-id'],'a');f.resolve(0,{error:'synthetic denied'},403);await p;
 assert.equal(f.ctx.remote,null);assert.equal(f.ctx.state.members.length,0);assert.equal(f.requests.length,1);
 assert.equal(f.clears(),1);
});
test('late success or 403 upload from old connection cannot refresh/toast/disconnect replacement',async()=>{
 for(const status of [200,403]){
  const f=fixture(),picker=pick(f),p=change(picker);assert.equal(f.requests.length,1);f.replace();f.resolve(0,{},status);await flush();
  for(let i=1;i<f.requests.length;i++)f.resolve(i,f.requests[i].path.endsWith('/admin/announcements')?{announcements:[]}:f.requests[i].path.endsWith('/admin/information')?{items:[]}:f.requests[i].path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:f.requests[i].path.endsWith('/admin/members')?{members:[]}:f.requests[i].path.endsWith('/admin/invitations')?{invitations:[]}:{});
  await p;assert.equal(f.requests.length,1);assert.equal(f.ctx.remote.token,'synthetic-B');assert.deepEqual(f.toasts,[]);assert.equal(f.clears(),0);
 }
});
const uploadReceipt={track:{id:'track-a',company_id:'a',is_active:true,has_audio_file:true,audio_file_path:'uploads/00000000-0000-4000-8000-000000000001.mp3'},broadcast_eligible:false};
const refreshPayload=(request,track=uploadReceipt.track)=>request.path.endsWith('/admin/tracks')?{tracks:[track]}:request.path.endsWith('/admin/announcements')?{announcements:[]}:request.path.endsWith('/admin/information')?{items:[]}:request.path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:request.path.endsWith('/admin/members')?{members:[]}:request.path.endsWith('/admin/invitations')?{invitations:[]}:{}; 
test('ambiguous successful HTTP upload is not a receipt or a promise of broadcast',async()=>{
 for(const [status,payload] of [[202,uploadReceipt],[200,{}],[200,{...uploadReceipt,track:{...uploadReceipt.track,id:'other'}}],[200,{...uploadReceipt,track:{...uploadReceipt.track,company_id:'other'}}],[200,{...uploadReceipt,track:{...uploadReceipt.track,has_audio_file:false}}],[200,{...uploadReceipt,track:{...uploadReceipt.track,is_active:false}}],[200,{...uploadReceipt,track:{...uploadReceipt.track,audio_file_path:'https://fixture.invalid/not-managed.mp3'}}],[200,{...uploadReceipt,broadcast_eligible:'false'}]]){
  const f=fixture(),picker=pick(f),p=change(picker);f.resolve(0,payload,status);await flush();
  // Settle the old implementation's spurious reads so its false notice can be observed.
  for(let i=1;i<f.requests.length;i++)f.resolve(i,refreshPayload(f.requests[i]));
  await p;assert.equal(f.requests.filter(r=>r.opts.method==='POST').length,1);assert.deepEqual(f.toasts,['trackUploadUnknown']);assert.equal(f.requests.length,1);
 }
});
test('ordinary scoped upload refreshes current state once; cancel clears selection; viewer cannot open picker',async()=>{
 const f=fixture(),picker=pick(f),p=change(picker);assert.equal(f.requests.length,1);assert.equal(picker.value,'');
 f.resolve(0,uploadReceipt);await flush();assert.equal(f.requests.length,10);
 assert.equal(f.requests[0].opts.redirect,'error');assert.equal(f.requests[0].opts.cache,'no-store');
 for(let i=1;i<10;i++)f.resolve(i,refreshPayload(f.requests[i]));
 await p;assert.equal(f.toasts.at(-1),'trackUploadSaved');
 const g=fixture(),q=pick(g);q.handlers.cancel({target:q});await change(q);assert.equal(g.requests.length,0);
 const h=fixture();h.ctx.remote.user.role='user';h.ctx.remote.companies[0].role='viewer';const r=pick(h);assert.equal(r.clicked,undefined);if(r.handlers.change)await change(r);assert.equal(h.requests.length,0);
});

test('exact upload receipt is distinct from a failed or mismatched library refresh and discarded after scope change',async()=>{
 for(const failure of ['unavailable','different','scope']){
  const f=fixture(),p=change(pick(f));f.resolve(0,uploadReceipt);await flush();assert.equal(f.requests.length,10);
  if(failure==='scope')f.replace();
  for(let i=1;i<10;i++)f.resolve(i,refreshPayload(f.requests[i],{...uploadReceipt.track,audio_file_path:'uploads/00000000-0000-4000-8000-000000000002.mp3'}),failure==='unavailable'&&i===2?503:200);
  await p;assert.equal(f.requests.filter(r=>r.opts.method==='POST').length,1);
  if(failure==='scope')assert.deepEqual(f.toasts,[]);else assert.equal(f.toasts.at(-1),'trackUploadRefreshUnconfirmed');
 }
});
test('upload server or transport failure after submission stays unconfirmed, never invites an automatic replay',async()=>{
 for(const failure of ['http','transport','timeout'])for(const stale of [false,true]){
  const f=fixture(),picker=pick(f),p=change(picker);assert.equal(f.requests.length,1);
  if(stale)f.replace();
  if(failure==='http')f.resolve(0,{error:'synthetic audit after commit failed'},503);
  else f.requests[0].reject(new DOMException('synthetic response lost',failure==='timeout'?'TimeoutError':'NetworkError'));
  await p;assert.equal(f.requests.length,1);assert.deepEqual(f.toasts,stale?[]:['trackUploadUnknown']);
  await change(picker);assert.equal(f.requests.length,1,'one consumed chooser never replays');
 }
});
test('exact upload receipt with omitted row in same scoped refresh is explicitly unconfirmed',async()=>{
 const f=fixture(),p=change(pick(f));f.resolve(0,uploadReceipt);await flush();assert.equal(f.requests.length,10);
 for(let i=1;i<10;i++)f.resolve(i,f.requests[i].path.endsWith('/admin/tracks')?{tracks:[]}:refreshPayload(f.requests[i]));
 await p;assert.equal(f.ctx.state.tracks.length,0);assert.equal(f.requests.filter(r=>r.opts.method==='POST').length,1);
 assert.equal(f.toasts.at(-1),'trackUploadRefreshUnconfirmed');
});
test('older chooser change/cancel cannot consume replacement track or its ticket',async()=>{
 for(const event of ['change','cancel']){
  const f=fixture();f.ctx.state.tracks=[{id:'track-a',companyId:'a'},{id:'track-b',companyId:'a'}];
  f.ctx.beginTrackAudioUpload('track-a');const a=f.$('trackAudioFile');
  f.ctx.beginTrackAudioUpload('track-b');const b=f.$('trackAudioFile');
  if(event==='change'){const p=change(a);if(f.requests.length)f.resolve(0,{error:'old fake'},400);await p;}else a.handlers.cancel({target:a});
  assert.notEqual(a,b,'each selection owns a distinct input');
  assert.equal(f.requests.length,0);assert.equal(b.clicked,1);
  const current=change(b);assert.equal(f.requests.length,1);assert.match(f.requests[0].path,/tracks\/track-b\/audio$/);
  f.resolve(0,{error:'synthetic failure'},400);await current;
  await change(b);assert.equal(f.requests.length,1,'same ticket may only consume once');
 }
});
test('scope invalidation then new chooser ignores old terminal event',async()=>{
 const f=fixture();f.ctx.state.tracks=[{id:'track-a',companyId:'a'},{id:'track-b',companyId:'a'}];
 f.ctx.beginTrackAudioUpload('track-a');const a=f.$('trackAudioFile');f.switchTo('b');f.switchTo('a');
 f.ctx.beginTrackAudioUpload('track-b');const b=f.$('trackAudioFile');const stale=change(a);if(f.requests.length)f.resolve(0,{},400);await stale;a.handlers.cancel({target:a});assert.equal(f.requests.length,0);
 const p=change(b);assert.equal(f.requests.length,1);assert.match(f.requests[0].path,/tracks\/track-b\/audio$/);f.resolve(0,{},400);await p;
});


test('archive-only refresh requires an exact uncached scoped tracks-list witness before confirming absence',async()=>{
 const target='6d8ab062-0f16-4fa9-ae27-cdd3be0039a0',other='7d8ab062-0f16-4fa9-ae27-cdd3be0039a0';
 const active={id:other,company_id:'a',is_active:true};
 for(const [payload,status,expected] of [
  [{},200,false],[{tracks:[]},202,false],[{tracks:[active,active]},200,false],
  [{tracks:[{...active,company_id:'foreign'}]},200,false],[{tracks:[{...active,is_active:false}]},200,false],
  [{tracks:[{...active,id:'malformed'}]},200,false],[{tracks:[{...active,companyId:'foreign'}]},200,false],
  [{tracks:[{...active,id:target}]},200,false],[{tracks:[]},200,true],[{tracks:[active]},200,true]
 ]){
  const f=fixture(),witness={id:target,confirmed:false},pending=f.ctx.refreshRemote(witness);
  const index=f.requests.findIndex(q=>q.path.endsWith('/admin/tracks'));assert.ok(index>=0);
  const request=f.requests[index];
  for(let i=0;i<f.requests.length;i++){
   const path=f.requests[i].path;
   f.resolve(i,i===index?payload:path.endsWith('/admin/announcements')?{announcements:[]}:path.endsWith('/admin/information')?{items:[]}:path.includes('/admin/audit-logs?')?{events:[],limit:50,offset:0,has_more:false}:path.endsWith('/admin/members')?{members:[]}:path.endsWith('/admin/invitations')?{invitations:[]}: {},i===index?status:200);
  }
  const refreshed=await pending;
  assert.equal(witness.confirmed,expected,JSON.stringify(payload));
  assert.equal(request.opts.cache,'no-store');assert.equal(request.opts.redirect,'error');assert.equal(request.opts.headers['x-company-id'],'a');
  if(expected)assert.equal(refreshed,true);
  assert.equal(f.requests.filter(q=>q.path.endsWith('/admin/tracks')).length,1);
 }
});
