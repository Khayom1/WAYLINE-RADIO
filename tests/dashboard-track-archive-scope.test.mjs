import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const start=source.includes('let activeTrackArchive=')?'let activeTrackArchive=':'async function action(';
const code=source.slice(source.indexOf(start),source.indexOf("document.addEventListener('click',e=>{const b=e.target?.closest?.('button')"));
const id='6d8ab062-0f16-4fa9-ae27-cdd3be0039a0', initial={id,companyId:'a',company_id:'a',row_version:'55',title:'Synthetic track',artist:'Synthetic artist',is_active:true};
function fixture({shared=true,accept=true,whileConfirm,reply,refresh=true,refreshMode='absent',storage=true}={}){
 let remote=shared?{token:'synthetic-A',user:{id:'actor-A'}}:null,company='a',role=shared?'editor':'local_admin',epoch=0,view={},page='library',loaded='a',state={tracks:[{...initial}]},attached=true;
 const calls=[],messages=[],prompts=[],row={dataset:{trackId:id}},button={dataset:{action:'delete-track',id},isConnected:true,disabled:false,closest:()=>row},list={contains:n=>attached&&(n===row||n===button)},section={contains:n=>attached&&(n===list||n===row||n===button)};
 const controls={switch(){remote={token:'synthetic-B',user:{id:'actor-B'}};company='b';epoch++;loaded='b'},companyABA(){epoch+=2},viewABA(){view={}},role(){role='viewer'},detach(){button.isConnected=false},reparent(){attached=false},row(){state.tracks=[{...state.tracks[0]}]},mutate(){state.tracks[0].title='Changed'},actor(){remote.user={id:'actor-B'}},token(){remote.token='replacement'},localState(){state={tracks:[...state.tracks]}},nested(){void ctx.action(button)}};
 const ctx={dict:{en:{},ru:{},tg:{}},get remote(){return remote},get state(){return state},get activePage(){return page},get stationViewEpoch(){return view},get adminScopeEpoch(){return epoch},get loadedRemoteCompanyId(){return loaded},
  selectedCompany:()=>company,currentRole:()=>role,canEdit:()=>role!=='viewer',canManageMembers:()=>false,canCreateCompany:()=>false,currentDashboardButton:b=>b===button&&b.isConnected&&!b.disabled,
  $:k=>k==='library'?section:k==='trackRows'?list:null,tr:k=>k,toast:x=>messages.push(x),apiBase:()=>'',AbortSignal,
  trackEditUuid:v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v),trackEditVersion:v=>typeof v==='string'&&/^[1-9][0-9]{0,9}$/.test(v)&&Number(v)<=4294967295,
  confirm(message){prompts.push(message);whileConfirm?.(controls);return accept;},
  async api(path,method){calls.push({path,method,company,token:remote?.token});return {ok:true};},
  async fetch(path,o){calls.push({path,method:o.method,company:o.headers['x-company-id'],token:o.headers.authorization,cache:o.cache,redirect:o.redirect,body:o.body});return reply?reply(controls):{status:200,redirected:false,json:async()=>({ok:true})};},
  async refreshRemote(witness){calls.push({refresh:true});if(refreshMode==='scope')controls.switch();else if(refresh&&['absent','malformed'].includes(refreshMode))state.tracks=[];
  if(witness)witness.confirmed=refresh&&refreshMode==='absent';return refresh;},
  save(){calls.push({save:true});},storageSet(){calls.push({save:true});return storage;},render(){},KEY:'synthetic',accessDenied(){calls.push({denied:true})}};
 vm.createContext(ctx);vm.runInContext(code,ctx);return {calls,messages,prompts,controls,button,get state(){return state;},run:()=>ctx.action(button)};
}
test('archive confirmation is bound to original exact account, company, view, row and control',async()=>{
 for(const move of ['switch','companyABA','viewABA','role','detach','reparent','row','mutate','actor','token']){
  const f=fixture({whileConfirm:c=>c[move]()});await f.run();assert.equal(f.prompts.length,1,move);assert.equal(f.calls.length,0,move);
 }
 const cancelled=fixture({accept:false});await cancelled.run();assert.equal(cancelled.calls.length,0);
 const refused=fixture({whileConfirm:()=>{throw Error('synthetic dialog failure')}});await refused.run();assert.equal(refused.calls.length,0);
 const nested=fixture({whileConfirm:c=>c.nested()});await nested.run();assert.equal(nested.prompts.length,1);assert.equal(nested.calls.filter(c=>c.method==='DELETE').length,1);

});
test('archive exact receipt and fresh list removal are not a broadcast claim',async()=>{
 const f=fixture();await f.run();assert.equal(f.prompts.length,1);assert.ok(f.prompts[0].includes(initial.title));assert.ok(f.prompts[0].includes(initial.artist));
 assert.deepEqual(f.calls,[{path:'/api/v1/admin/tracks/'+id,method:'DELETE',company:'a',token:'Bearer synthetic-A',cache:'no-store',redirect:'error',body:undefined},{refresh:true}]);
 assert.equal(f.state.tracks.length,0);assert.deepEqual(f.messages,['trackArchiveSaved']);
});
test('ambiguous or lost archive receipt never confirms success, refreshes or retries automatically',async()=>{
 for(const reply of [()=>({status:202,redirected:false,json:async()=>({ok:true})}),()=>({status:200,redirected:true,json:async()=>({ok:true})}),()=>({status:200,redirected:false,json:async()=>({})}),()=>({status:200,redirected:false,json:async()=>({ok:'true'})}),()=>({status:503,redirected:false,json:async()=>({error:'synthetic audit failure'})}),()=>{throw Error('synthetic lost response')}]){const f=fixture({reply});await f.run();assert.equal(f.calls.length,1);assert.deepEqual(f.messages,['trackArchiveUnknown']);}
 const denied=fixture({reply:()=>({status:403,redirected:false,json:async()=>({})})});await denied.run();assert.deepEqual(denied.calls.at(-1),{denied:true});
});
test('archive receipt with contradictory or inaccessible refreshed library remains distinguished; stale scope stays silent',async()=>{
 for(const opts of [{refresh:false},{refreshMode:'present'},{refreshMode:'malformed'},{refreshMode:'scope'}]){const f=fixture(opts);await f.run();assert.equal(f.calls.filter(c=>c.method==='DELETE').length,1);assert.deepEqual(f.messages,opts.refreshMode==='scope'?[]:['trackArchiveRefreshUnconfirmed']);}
 const stale=fixture({reply:c=>{c.switch();return {status:403,redirected:false,json:async()=>({})}}});await stale.run();assert.equal(stale.calls.length,1);assert.deepEqual(stale.messages,[]);
});
test('local archive only removes reviewed row, refuses malformed/duplicate or retired state, and discloses storage failure',async()=>{
 for(const move of ['viewABA','detach','localState','row','mutate']){const f=fixture({shared:false,whileConfirm:c=>c[move]()});await f.run();assert.equal(f.calls.length,0);assert.equal(f.state.tracks.length,1);}
 for(const kind of ['foreign','duplicate','inactive','version']){const f=fixture();if(kind==='foreign')f.state.tracks[0].company_id='b';if(kind==='duplicate')f.state.tracks.push({...initial});if(kind==='inactive')f.state.tracks[0].is_active=false;if(kind==='version')f.state.tracks[0].row_version='invalid';await f.run();assert.equal(f.prompts.length,0);assert.equal(f.calls.length,0);}
 const f=fixture({shared:false,storage:false});f.state.tracks.push({...initial,id:'local-other',companyId:'b',company_id:'b'});await f.run();assert.equal(f.state.tracks.length,1);assert.equal(f.state.tracks[0].id,'local-other');assert.deepEqual(f.calls,[{save:true}]);assert.deepEqual(f.messages,['trackArchiveSession']);
});
