import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(process.env.WAYLINE_DASHBOARD_UNDER_TEST||new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const row=id=>({id:String(id),action:'synthetic.event',entity_type:'fixture',entity_id:null,details:{},created_at:'2026-12-27T00:00:00.000Z',email:null});
const rows=(start,count)=>Array.from({length:count},(_,i)=>row(start-i));
const page=(events,offset=50,has_more=false)=>({events,limit:50,offset,has_more});
const response=(body,status=200,redirected=false)=>({status,ok:status>=200&&status<300,redirected,json:async()=>body});
function fixture({first=rows(100,50),offset=50,hasMore=true}={}){
 let company='a',epoch=1,role='company_admin',sequence=1,connection={token:'synthetic'},loaded='a',rendered=0,denied=0;
 const calls=[],pending=[],toasts=[],nodes=new Map(),state={auditLogs:first,auditOffset:offset,auditHasMore:hasMore};
 const $=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:'',hidden:false,disabled:false});return nodes.get(id)};
 const current=t=>t&&t.connection===connection&&t.company===company&&t.epoch===epoch&&t.role===role;
 const capture=()=>({connection,company,epoch,role});
 const ctx={state,activeAudit:null,auditObservation:null,get remoteRefreshSequence(){return sequence},get loadedRemoteCompanyId(){return loaded},get remote(){return connection},
  captureRemoteScope:capture,captureAdminScope:()=>role==='company_admin'&&loaded===company?capture():null,remoteScopeCurrent:current,adminScopeCurrent:current,sameAdminScope:(a,b)=>a&&b&&a.connection===b.connection&&a.company===b.company&&a.epoch===b.epoch&&a.role===b.role,canManageMembers:()=>role==='company_admin',
  AbortSignal,BigInt,Date,apiBase:()=>'',tr:k=>k,$,escape:s=>String(s??''),toast:x=>toasts.push(x),renderActivity(){rendered++},accessDenied(){denied++;connection=null},
  api(path){calls.push({path});return new Promise((resolve,reject)=>pending.push({resolve,reject,raw:false}))},
  fetch(path,opts){calls.push({path,opts});return new Promise((resolve,reject)=>pending.push({resolve,reject,raw:true}))},
  refreshRemote:async()=>{calls.push({refresh:true});sequence++;return true;}
 };
 vm.createContext(ctx);
 const helpers=source.includes('function validAuditPage(')?part('function validAuditPage(','let announcementReviewWitness='):'';
 vm.runInContext(helpers+part('function renderActivity(){','let healthRequestInFlight='),ctx);
 if(helpers)ctx.auditObservation={ticket:capture(),sequence,rows:first,offset,hasMore,blocked:null};
 return {ctx,state,calls,pending,toasts,nodes,render:()=>ctx.renderActivity(),run:()=>ctx.loadMoreActivity(),answer:(body,status=200,redirected=false)=>{const p=pending.shift();p.resolve(p.raw?response(body,status,redirected):body)},deny:()=>denied,rotate(){epoch++},refresh(){sequence++},changeOffset(){state.auditOffset++},setRole(v){role=v},swapRows(){state.auditLogs=[...state.auditLogs]}};
}
test('overlapping or duplicate offset page keeps prior observations and stops pagination until refresh',async()=>{
 for(const next of [[row(51),row(50)],[row(50),row(50)]]){const f=fixture(),p=f.run();f.answer(page(next));await p;assert.equal(f.state.auditLogs.length,50);assert.equal(f.state.auditOffset,50);await f.run();assert.equal(f.calls.length,1);f.render();assert.match(f.nodes.get('auditPageStatus').textContent,/auditPage/);}
});
test('wrong receipt offset, limit, has_more, status, redirect or ID cannot append',async()=>{
 for(const [body,status,redirected] of [[page([row(50)],51),200,false],[{...page([row(50)]),limit:100},200,false],[page([row(50)],50,'false'),200,false],[page([row(50)]),206,false],[page([row(50)]),200,true],[page([row('01')]),200,false],[page([row('9223372036854775808')]),200,false],[page([],50,false),200,false],[page([row(50)],50,true),200,false]]){
  const f=fixture(),p=f.run();f.answer(body,status,redirected);await p;assert.equal(f.state.auditLogs.length,50);assert.equal(f.state.auditOffset,50);assert.equal(f.state.auditHasMore,true);
 }
});
test('exact page appends only with no-store scope headers and exact offset; final page is not history completeness proof',async()=>{
 const f=fixture(),p=f.run();f.answer(page([row(50),row(49)]));await p;
 assert.equal(f.state.auditLogs.length,52);assert.equal(f.state.auditOffset,52);assert.equal(f.state.auditHasMore,false);
 assert.equal(f.calls[0].opts.cache,'no-store');assert.equal(f.calls[0].opts.redirect,'error');assert.equal(f.calls[0].opts.headers['x-company-id'],'a');
 f.render();assert.match(f.nodes.get('auditPageStatus').textContent,/auditPage/);
});
test('offset above actual server cap is never requested; pending page identity and stale denial do not touch new scope',async()=>{
 const cap=fixture({first:[],offset:5050,hasMore:true});const p=cap.run();if(cap.pending.length)cap.answer(page([],5050));await p;assert.equal(cap.calls.length,0);
 for(const mutate of ['rotate','refresh','changeOffset','swapRows']){const f=fixture(),p=f.run();f[mutate]();f.answer(page([row(50)]),403,false);await p;assert.equal(f.state.auditLogs.length,50);assert.equal(f.deny(),0);}
});
test('read-only first-page contract distinguishes exact empty list from malformed or noncurrent data',async()=>{
 const f=fixture();assert.equal(typeof f.ctx.readAuditPage,'function');
 let p=f.ctx.readAuditPage(f.ctx.captureRemoteScope(),1,0);f.answer(page([],0,false));assert.equal((await p).events.length,0);
 p=f.ctx.readAuditPage(f.ctx.captureRemoteScope(),1,0);f.answer(page([],50,false));await assert.rejects(p);
 p=f.ctx.readAuditPage(f.ctx.captureRemoteScope(),1,0);f.rotate();f.answer(page([],0,false),403);await assert.rejects(p,e=>e.stale===true);assert.equal(f.deny(),0);
});

test('same-scope old observations survive initial refresh failure, without pretending a current empty page',()=>{
 const f=fixture();f.refresh();f.ctx.acceptAuditFirst(f.ctx.captureRemoteScope(),2,null);f.render();
 assert.equal(f.state.auditLogs.length,50);assert.match(f.nodes.get('auditPageStatus').textContent,/auditPagePrevious/);
 assert.equal(f.nodes.get('loadMoreActivity').disabled,true);
 f.ctx.acceptAuditFirst(f.ctx.captureRemoteScope(),2,page([],0,false));f.render();
 assert.equal(f.state.auditLogs.length,0);assert.match(f.nodes.get('activityList').innerHTML,/auditPageEmpty/);
 f.rotate();f.render();assert.equal(f.nodes.get('activityList').innerHTML,'');assert.match(f.nodes.get('auditPageStatus').textContent,/auditPageUnavailable/);
});

test('missing audit actor is not inferred to be System, in each interface language',()=>{
 const actualDict={en:{},ru:{},tg:{}};const auditLocaleRows=source.split('\n').filter(line=>line.startsWith('Object.assign(dict.')&&line.includes('auditRefresh:'));assert.equal(auditLocaleRows.length,3);vm.runInNewContext(auditLocaleRows.join('\n'),{dict:actualDict});
 const escapeSource=source.match(/^const escape=(.*);$/m)[1];const actualEscape=vm.runInNewContext(escapeSource);
 const expected={en:'Actor unavailable',ru:'Исполнитель неизвестен',tg:'Иҷрокунанда маълум нест'};
 for(const [lang,label] of Object.entries(expected)){
   const entries=[{...row(4),email:null},{...row(3),email:''},{...row(2),email:' \t '},{...row(1),email:'fixture<&@example.invalid'}];
   const f=fixture({first:entries,offset:4,hasMore:false});f.ctx.tr=k=>actualDict[lang][k]||k;f.ctx.escape=actualEscape;f.render();
   let rendered=f.nodes.get('activityList').innerHTML;assert.equal(rendered.split(label).length,4);assert.doesNotMatch(rendered,/>System ·/);assert.match(rendered,/fixture&lt;&amp;@example\.invalid/);assert.equal(f.calls.length,0);
   f.refresh();f.render();assert.match(f.nodes.get('activityList').innerHTML,/fixture&lt;&amp;@example\.invalid/);assert.equal(f.nodes.get('auditPageStatus').textContent,actualDict[lang].auditPagePrevious);
   f.rotate();f.render();assert.equal(f.nodes.get('activityList').innerHTML,'');
   const empty=fixture({first:[],offset:0,hasMore:false});empty.ctx.tr=k=>actualDict[lang][k]||k;empty.render();assert.match(empty.nodes.get('activityList').innerHTML,/class="empty"/);assert.equal(empty.calls.length,0);
 }
});
