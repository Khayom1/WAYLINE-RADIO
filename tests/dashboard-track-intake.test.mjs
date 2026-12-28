import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const start=source.includes('let activeTrackCreate=')?'let activeTrackCreate=':'async function addTrack(';
const code=source.slice(source.indexOf(start),source.indexOf('Object.assign(dict.en,{sourceCreateName:'));
const initial=['Title','Artist','','','all','Agreement','','https://fixture.invalid/proof','Rights holder','','YES','NO','VERIFY',''];
function fixture({shared=true,answers=initial,move,reply,refresh=true,held=false,storage=true}={}){
 let remote=shared?{token:'synthetic'}:null,company='tenant-a',epoch=1,role=shared?'editor':'local_admin',page='library',view={},loaded=company,prompts=0;
 const calls=[],messages=[],state={tracks:[]};let attached=true;const section={contains:b=>attached&&b===button},button={dataset:{action:'add-track'},isConnected:true,disabled:false};
 let release;const suspended=new Promise(r=>release=r);
 const controls={switchCompany(){company='tenant-b';loaded=company;epoch++},scopeABA(){epoch+=2},viewABA(){view={}},detach(){button.isConnected=false},reparent(){attached=false},downgrade(){role='viewer'},replaceConnection(){remote={token:'other'}},unload(){loaded=''}};
 const ctx={state,get remote(){return remote},selectedCompany:()=>company,currentRole:()=>role,canEdit:()=>role!=='viewer',get adminScopeEpoch(){return epoch},get activePage(){return page},get stationViewEpoch(){return view},get loadedRemoteCompanyId(){return loaded},$:id=>id==='library'?section:null,currentDashboardButton:b=>b===button&&b.isConnected&&!b.disabled,apiBase:()=>'',AbortSignal,URL,Date,tr:k=>k,toast:x=>messages.push(x),
  validDateOnly:v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!v.startsWith('0000-')&&Number.isFinite(Date.parse(v+'T00:00:00.000Z'))&&new Date(v+'T00:00:00.000Z').toISOString().slice(0,10)===v,canonicalExpiry:v=>v===null?null:typeof v==='string'?v.slice(0,10):undefined,isHttpsUrl:v=>{try{const u=new URL(v);return u.protocol==='https:'&&u.hostname&&!u.username&&!u.password}catch{return false}},
  prompt(){const i=prompts++%answers.length;move?.(i,controls);return answers[i]??null},
  save(){calls.push({save:true});return storage},storageSet(){calls.push({save:true});return storage},render(){},KEY:'fixture',eligible:()=>false,
  async api(path,method,payload){calls.push({path,method,payload,company});return {}},
  async fetch(path,options){const body=JSON.parse(options.body);calls.push({path,method:options.method,body,company:options.headers['x-company-id'],cache:options.cache,redirect:options.redirect});
   const {category,...fields}=body;const data={track:{id:'6d8ab062-0f16-4fa9-ae27-cdd3be0039a0',company_id:options.headers['x-company-id'],category_id:category&&category.toLowerCase()!=='uncategorized'?'7d8ab062-0f16-4fa9-ae27-cdd3be0039a0':null,row_version:'123',...fields,audio_url:fields.audio_url||null,audio_file_path:null,is_active:true},broadcast_eligible:false,policy_reason:'synthetic'};
   return reply?reply(data,controls):{status:201,redirected:false,json:async()=>data};},
  async refreshRemote(){calls.push({refresh:true});if(held)await suspended;return refresh},accessDenied(){calls.push({denied:true})}
 };
 vm.createContext(ctx);vm.runInContext(code,ctx);return {calls,messages,state,controls,button,release,run:()=>ctx.addTrack(button),get prompts(){return prompts}};
}
test('each of fourteen Cancel clicks terminates immediately without local or remote mutation',async()=>{
 for(const shared of [true,false])for(let i=0;i<initial.length;i++){const answers=[...initial];answers[i]=null;const f=fixture({shared,answers});await f.run();assert.equal(f.prompts,i+1,'cancel phase '+i);assert.equal(f.calls.length,0,'cancel phase '+i);assert.equal(f.state.tracks.length,0);}
});
test('company, view, connection, role and attachment retirement during prompts prevent mutation',async()=>{
 for(const shared of [true,false])for(const move of ['switchCompany','scopeABA','viewABA','detach','reparent'])for(const at of [0,4,13]){const f=fixture({shared,move:(i,c)=>{if(i===at)c[move]()}});await f.run();assert.equal(f.calls.length,0,move+' '+at);assert.equal(f.state.tracks.length,0);}
 for(const move of ['downgrade','replaceConnection','unload']){const f=fixture({move:(i,c)=>{if(i===7)c[move]()}});await f.run();assert.equal(f.calls.length,0,move);}
});
test('blank optional answers are admitted without converting them into rights assertions',async()=>{
 const f=fixture({shared:false});await f.run();assert.equal(f.prompts,14);assert.equal(f.state.tracks.length,1);const t=f.state.tracks[0];
 assert.equal(t.composer,'');assert.equal(t.album,'');assert.equal(t.licenseSource,'');assert.equal(t.audioUrl,'');assert.equal(t.expires,'');assert.equal(t.commercialAllowed,true);assert.equal(t.streamingAllowed,false);assert.equal(t.licenseVerified,true);assert.deepEqual(f.calls,[{save:true}]);
});
test('remote exact 201 scoped receipt confirms catalogue only; refresh failure is distinct',async()=>{
 for(const refresh of [true,false]){const f=fixture({refresh});await f.run();const p=f.calls[0];assert.equal(p.path,'/api/v1/admin/tracks');assert.equal(p.method,'POST');assert.equal(p.company,'tenant-a');assert.equal(p.cache,'no-store');assert.equal(p.redirect,'error');assert.equal(p.body.commercial_allowed,true);assert.equal(p.body.streaming_allowed,false);assert.equal(p.body.license_verified,true);assert.equal(p.body.license_expires_at,null);assert.equal(f.messages.at(-1),refresh?'trackCreateSaved':'trackCreateRefreshFailed');}
});
test('ambiguous response or stale scope never displays metadata saved or eligibility',async()=>{
 for(const reply of [p=>({status:202,redirected:false,json:async()=>p}),p=>({status:201,redirected:true,json:async()=>p}),()=>({status:201,redirected:false,json:async()=>({})}),p=>({status:201,redirected:false,json:async()=>({...p,track:{...p.track,commercial_allowed:false}})}),p=>({status:201,redirected:false,json:async()=>({...p,track:{...p.track,company_id:'tenant-b'}})}),p=>({status:201,redirected:false,json:async()=>({...p,track:{...p.track,id:p.track.id+'\n'}})}),p=>({status:201,redirected:false,json:async()=>({...p,track:{...p.track,row_version:'123\n'}})}),()=>{throw Error('synthetic network')}]){const f=fixture({reply});await f.run();assert.equal(f.calls.length,1);assert.equal(f.messages.at(-1),'trackCreateUnknown');}
 const stale=fixture({reply:(p,c)=>{c.scopeABA();return {status:201,redirected:false,json:async()=>p}}});await stale.run();assert.equal(stale.calls.length,1);assert.equal(stale.messages.length,0);
});
test('duplicate click during posted refresh cannot create a second track',async()=>{
 const f=fixture({held:true});const first=f.run();await new Promise(setImmediate);const count=f.prompts;const second=f.run();await new Promise(setImmediate);const n=f.calls.filter(c=>c.method==='POST').length,after=f.prompts;f.release();await Promise.all([first,second]);assert.equal(after,count);assert.equal(n,1);
});
test('invalid shared metadata stops before fetch and local deliberate blank license remains blocked metadata',async()=>{
 for(const [i,invalid] of [[0,'x'.repeat(201)],[5,''],[6,'x'.repeat(501)],[7,'https://user:secret@fixture.invalid/'],[9,'file:///synthetic'],[13,'2090-02-30']]){
  const answers=[...initial];answers[i]=invalid;const f=fixture({answers});await f.run();assert.equal(f.calls.length,0);assert.equal(f.messages.at(-1),'trackCreateInvalid');
 }
 const answers=[...initial];answers[5]='';const f=fixture({shared:false,answers,storage:false});await f.run();assert.equal(f.state.tracks[0].licenseType,'');assert.equal(f.messages.at(-1),'trackCreateSession');
});
test('stale denial cannot reset replacement connection, current denial is scoped',async()=>{
 const current=fixture({reply:()=>({status:403,redirected:false,json:async()=>({})})});await current.run();assert.deepEqual(current.calls.at(-1),{denied:true});
 const stale=fixture({reply:(_,c)=>{c.replaceConnection();return {status:403,redirected:false,json:async()=>({})}}});await stale.run();assert.equal(stale.calls.length,1);assert.equal(stale.messages.length,0);
});
test('new blank or reserved uncategorized input is unassigned, while exact legacy/custom names stay distinct',async()=>{
 for(const category of ['', '  ', 'Uncategorized', 'uNcAtEgOrIzEd']){
  const answers=[...initial];answers[4]=category;
  const f=fixture({shared:false,answers});f.state.tracks.push({id:'old',companyId:'tenant-a',category:'Uncategorized'});
  await f.run();assert.equal(f.state.tracks[0].category,null);assert.equal(f.state.tracks[1].category,'Uncategorized');
  const remote=fixture({answers});await remote.run();assert.equal(remote.calls[0].body.category,'');assert.equal(remote.messages.at(-1),'trackCreateSaved');
 }
 const answers=[...initial];answers[4]='  custom category  ';const local=fixture({shared:false,answers});await local.run();assert.equal(local.state.tracks[0].category,'custom category');
});
