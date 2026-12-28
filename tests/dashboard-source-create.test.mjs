import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const start=source.includes('const sourceCreateBarriers=')?'const sourceCreateBarriers=':'async function addSource(';
const code=source.slice(source.indexOf(start),source.indexOf('async function addAnnouncement('));
function fixture({shared=true,answers=[' Feed name ','https://FIXTURE.invalid:443/feed','RU'],confirm=true,move=null,reply=null,refresh=true,held=false,storage=true}={}){
 let remote=shared?{token:'synthetic'}:null,company='tenant-a',epoch=1,role=shared?'editor':'local_admin',page='information',view={},loaded=company,prompts=0,confirms=0,attachment=true;
 const calls=[],messages=[],state={sources:[]};const originalPage={contains:x=>attachment&&x===button};let currentPage=originalPage;
 const button={dataset:{action:'add-source'},isConnected:true,disabled:false};let release;const suspended=new Promise(r=>release=r);
 const controls={switchCompany(){company='tenant-b';loaded=company;epoch++},scopeABA(){epoch+=2},viewABA(){page='library';view={};page='information';view={}},detach(){button.isConnected=false},reparent(){attachment=false;currentPage={contains:()=>true}},downgrade(){role='viewer'},replaceConnection(){remote={token:'other'}},unload(){loaded=''}};
 const ctx={state,get remote(){return remote},selectedCompany:()=>company,currentRole:()=>role,canEdit:()=>role!=='viewer',get adminScopeEpoch(){return epoch},get activePage(){return page},get stationViewEpoch(){return view},get loadedRemoteCompanyId(){return loaded},
  $:id=>id==='information'?currentPage:null,currentDashboardButton:b=>b===button&&b.isConnected&&!b.disabled,apiBase:()=>'',AbortSignal,URL,Date,tr:k=>k,toast:x=>messages.push(x),
  prompt(){const i=prompts++%answers.length;move?.(i,controls);return answers[i]??null},confirm(){confirms++;move?.(3,controls);return confirm},
  save(){calls.push({save:true});if(!storage)messages.push('storageDenied');return storage},storageSet(){calls.push({save:true});return storage},render(){},KEY:'fixture',
  async api(path,method,payload){calls.push({path,method,payload});return {}},
  async fetch(path,options){const body=JSON.parse(options.body);calls.push({path,method:options.method,body,company:options.headers['x-company-id'],cache:options.cache,redirect:options.redirect});
   const data={source:{id:'6d8ab062-0f16-4fa9-ae27-cdd3be0039a0',company_id:options.headers['x-company-id'],...body,is_enabled:true}};
   return reply?reply(data,controls):{status:201,redirected:false,json:async()=>data};},
  async refreshRemote(){calls.push({refresh:true});if(held)await suspended;return refresh},accessDenied(){calls.push({denied:true});}
 };
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {calls,messages,state,button,controls,release,run:()=>ctx.addSource(button),get prompts(){return prompts},get confirms(){return confirms}};
}
test('all three prompt cancellations and final confirmation result in no local or remote mutation',async()=>{
 for(const shared of [false,true])for(const i of [0,1,2]){const answers=['Name','https://fixture.invalid/feed','en'];answers[i]=null;const f=fixture({shared,answers});await f.run();assert.equal(f.prompts,i+1);assert.equal(f.calls.length,0);assert.equal(f.state.sources.length,0);}
 for(const shared of [false,true]){const f=fixture({shared,confirm:false});await f.run();assert.equal(f.confirms,1);assert.equal(f.calls.length,0);assert.equal(f.state.sources.length,0);}
});
test('scope or presentation revoked during proposal or confirmation cannot create any source',async()=>{
 for(const shared of [true,false])for(const i of [0,1,2,3])for(const move of ['switchCompany','scopeABA','viewABA','detach','reparent']){const f=fixture({shared,move:(at,c)=>{if(i===at)c[move]()}});await f.run();assert.equal(f.calls.length,0,move+' at '+i);assert.equal(f.state.sources.length,0);}
 for(const move of ['downgrade','replaceConnection','unload']){const f=fixture({move:(i,c)=>{if(i===2)c[move]()}});await f.run();assert.equal(f.calls.length,0);}
});
test('invalid values refuse before mutation; URL does not accept credentials or non-HTTPS',async()=>{
 for(const answers of [['x'.repeat(121),'https://fixture.invalid/feed','en'],['Name','http://fixture.invalid','en'],['Name','https://user:secret@fixture.invalid','en'],['Name','https://localhost','en'],['Name','https://x.local','en'],['Name','https://fixture.invalid',''],['Name','https://fixture.invalid','fr']]){const f=fixture({answers});await f.run();assert.equal(f.calls.length,0);assert.equal(f.state.sources.length,0);}
});
test('exact 201 scoped normalized receipt and truthful refresh failure',async()=>{
 for(const refresh of [true,false]){const f=fixture({refresh});await f.run();assert.equal(f.confirms,1);assert.equal(f.calls.length,2);assert.deepEqual(f.calls[0],{path:'/api/v1/admin/sources',method:'POST',body:{name:'Feed name',feed_url:'https://fixture.invalid/feed',original_language:'ru',source_type:'rss'},company:'tenant-a',cache:'no-store',redirect:'error'});assert.equal(f.messages.at(-1),refresh?'sourceCreateSaved':'sourceCreateRefreshFailed');assert.equal(f.state.sources.length,0);}
});
test('ambiguous receipt never claims creation or automatically retries the same canonical URL',async()=>{
 const cases=[p=>({status:202,redirected:false,json:async()=>p}),p=>({status:201,redirected:true,json:async()=>p}),()=>({status:201,redirected:false,json:async()=>({})}),...['company_id','feed_url','name','original_language','source_type','is_enabled','id'].map(k=>p=>({status:201,redirected:false,json:async()=>({source:{...p.source,[k]:null}})})),()=>{throw new Error('network')}];
 for(const reply of cases){const f=fixture({reply});await f.run();assert.equal(f.calls.length,1);assert.equal(f.messages.at(-1),'sourceCreateUnknown');await f.run();assert.equal(f.calls.filter(x=>x.method==='POST').length,1);assert.deepEqual(f.calls.at(-1),{refresh:true});}
});
test('in-flight source operation lease covers response and refresh even across company ABA',async()=>{
 const f=fixture({held:true});const first=f.run();await new Promise(setImmediate);assert.deepEqual(f.calls.at(-1),{refresh:true});f.controls.scopeABA();const count=f.prompts;const second=f.run();await new Promise(setImmediate);const after=f.prompts,posts=f.calls.filter(x=>x.method==='POST').length;f.release();await Promise.all([first,second]);assert.equal(after,count);assert.equal(posts,1);
});
test('local demo never posts; browser storage failure is reported rather than overwritten',async()=>{
 for(const storage of [true,false]){const f=fixture({shared:false,storage});await f.run();assert.equal(f.state.sources.length,1);assert.equal(f.state.sources[0].companyId,'tenant-a');assert.equal(f.state.sources[0].url,'https://fixture.invalid/feed');assert.deepEqual(f.calls,[{save:true}]);assert.equal(f.messages.at(-1),storage?'sourceCreateDemo':'sourceCreateSession');}
});

test('stale denial cannot disconnect the replacement connection; exact current denial can',async()=>{
 const stale=fixture({reply:(_,c)=>{c.replaceConnection();return {status:403,redirected:false,json:async()=>({})}}});
 await stale.run();assert.equal(stale.calls.length,1);assert.equal(stale.messages.length,0);
 const current=fixture({reply:()=>({status:403,redirected:false,json:async()=>({})})});await current.run();assert.deepEqual(current.calls.at(-1),{denied:true});
});
test('exact duplicate response refreshes read-only; a second explicit action remains fenced',async()=>{
 const f=fixture({reply:()=>({status:409,redirected:false,json:async()=>({})})});
 await f.run();assert.equal(f.messages.at(-1),'sourceCreateConflict');assert.deepEqual(f.calls.at(-1),{refresh:true});
 await f.run();assert.equal(f.calls.filter(c=>c.method==='POST').length,1);assert.equal(f.messages.at(-1),'sourceCreateReview');
});
