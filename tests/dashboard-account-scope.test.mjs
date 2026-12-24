import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const fn=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b)};
function fixture(){
 let company='a',remote={token:'synthetic-session-A',user:{role:'user'},companies:[{id:'a',role:'company_admin'},{id:'b',role:'company_admin'}]};
 const pending=[],apiCalls=[],toasts=[],clipboard=[],prompts=[];let renders=0,refreshes=0,change;
 const state={auditLogs:[{id:'A0'}],auditOffset:1,auditHasMore:true,members:[{id:'member',role:'viewer'}]};
 const ctx={remote,state,loadedRemoteCompanyId:'a',remoteRefreshSequence:0,selectedCompany:()=>company,
   api(path,method,data){apiCalls.push({path,method,data,company});return new Promise((resolve,reject)=>pending.push({resolve,reject}));},
   toast:m=>toasts.push(m),renderActivity:()=>renders++,
   refreshRemote:async()=>{refreshes++;ctx.remoteRefreshSequence++;ctx.loadedRemoteCompanyId=company;return true;},
   tr:k=>k,prompt:(label,value)=>{prompts.push([label,value]);return label==='inviteEmailPrompt'?'test@example.invalid':label==='inviteRolePrompt'?'editor':null;},
   confirm:()=>true,window:{location:{origin:'https://radio.example.invalid'}},navigator:{clipboard:{async writeText(v){clipboard.push(v);}}},
   $:id=>({addEventListener(_,cb){change=cb;}}),render(){},encodeURIComponent};
 const declarations=source.split('\n').filter(l=>l.startsWith('function currentRole()')||l.startsWith('function canManageMembers()')||l.startsWith('function validRemoteSession(')).join('\n');
 const helpers=source.includes('let adminScopeEpoch=')?fn('let adminScopeEpoch=','const companyName='):'';
 const onchange=source.split('\n').find(l=>l.startsWith("$('companySelect').addEventListener"));
 vm.createContext(ctx);vm.runInContext(declarations+'\n'+helpers+'\n'+fn('async function loadMoreActivity(){','let healthRequestInFlight')+'\n'+fn('async function addInvitation(){','async function scheduleAnnouncement(')+'\n'+onchange,ctx);
 const switchTo=(next)=>{company=next;change();ctx.state={auditLogs:[{id:next.toUpperCase()+'0'}],auditOffset:1,auditHasMore:true,members:[]};};
 return {ctx,apiCalls,pending,clipboard,prompts,toasts,counts:()=>[renders,refreshes],switchTo,downgrade:()=>{ctx.remote.companies.find(c=>c.id===company).role='viewer';}, replaceSession:()=>{ctx.remote={token:'synthetic-session-B',user:{role:'user'},companies:[{id:company,role:'company_admin'}]};ctx.state={auditLogs:[{id:'B0'}],auditOffset:1,auditHasMore:true,members:[]}},disconnect:()=>{ctx.remote=null;ctx.state={auditLogs:[],auditOffset:0,auditHasMore:false,members:[]}},audit:()=>ctx.loadMoreActivity(),invite:()=>ctx.addInvitation(),revoke:()=>ctx.revokeInvitation('synthetic-id'),resolveAudit:()=>pending.shift().resolve({events:[{id:'A1'}],has_more:false}),resolveInvite:()=>pending.shift().resolve({invitation:{token:'synthetic-invitation-token'}})};
}
test('deferred audit after company switch and A→B→A never mutates replacement list',async()=>{
 for(const back of [false,true]){const f=fixture(),p=f.audit();f.switchTo('b');if(back)f.switchTo('a');f.resolveAudit();await p;assert.equal(f.ctx.state.auditLogs.length,1);assert.equal(f.ctx.state.auditLogs[0].id,back?'A0':'B0');assert.equal(f.toasts.length,0);}
});
test('deferred audit after same-company session replacement, disconnect, or role downgrade never appends',async()=>{
 for(const mutate of ['replaceSession','disconnect','downgrade']){const f=fixture(),p=f.audit();const before=structuredClone(f.ctx.state.auditLogs);f[mutate]();const expected=structuredClone(f.ctx.state.auditLogs);f.resolveAudit();await p;assert.deepEqual(f.ctx.state.auditLogs,expected);assert.equal(f.toasts.length,0);}
});
test('single-flight audit and exact offset with ordinary success',async()=>{
 const f=fixture(),p=f.audit(),second=f.audit();assert.equal(f.apiCalls.length,1);await second;f.resolveAudit();await p;assert.deepEqual(f.ctx.state.auditLogs.map(x=>x.id),['A0','A1']);assert.equal(f.ctx.state.auditOffset,2);assert.equal(f.ctx.state.auditHasMore,false);
});
test('audit page discarded if refresh or offset changes; stale errors never toast',async()=>{
 for(const mutate of ['refresh','offset','reject']){const f=fixture(),p=f.audit();if(mutate==='refresh')f.ctx.remoteRefreshSequence++;if(mutate==='offset')f.ctx.state.auditOffset=2;
  if(mutate==='reject'){f.switchTo('b');f.pending.shift().reject(Error('synthetic stale error'))}else f.resolveAudit();await p;assert.equal(f.ctx.state.auditLogs.length,1);assert.equal(f.toasts.length,0);}
});
test('late invitation from any replaced scope is never presented or copied',async()=>{
 for(const mutate of ['switch','back','replaceSession','disconnect','downgrade']){const f=fixture(),p=f.invite();if(mutate==='switch')f.switchTo('b');else if(mutate==='back'){f.switchTo('b');f.switchTo('a')}else f[mutate]();f.resolveInvite();await p;
  assert.equal(f.clipboard.length,0);assert.equal(f.prompts.filter(x=>x[0]==='inviteLinkCopyFallback').length,0);assert.equal(f.toasts.length,0);}
});
test('same scope invitation explicit copy prompt once, no automatic clipboard or duplicate POST',async()=>{
 const f=fixture(),p=f.invite(),duplicate=f.invite();assert.equal(f.apiCalls.length,1);await duplicate;f.resolveInvite();await p;assert.equal(f.clipboard.length,0);assert.equal(f.prompts.filter(x=>x[0]==='inviteLinkCopyFallback').length,1);assert.deepEqual(f.toasts,['inviteCreated']);assert.equal(f.counts()[1],1);
});
test('stale invitation failure and revoke completion cannot refresh new context or toast',async()=>{
 const f=fixture(),p=f.invite();f.replaceSession();f.pending.shift().reject(Error('synthetic stale'));await p;assert.equal(f.toasts.length,0);
 const g=fixture(),q=g.revoke();g.switchTo('b');const before=g.counts()[1];g.pending.shift().resolve({ok:true});await q;assert.equal(g.counts()[1],before);assert.equal(g.toasts.length,0);
});
test('login response after disconnect or newer login cannot restore a stale session',async()=>{
 const declarations=source.split('\n').filter(l=>l.startsWith('function currentRole()')||l.startsWith('function canManageMembers()')||l.startsWith('function validRemoteSession(')).join('\n');
 const helpers=source.includes('let adminScopeEpoch=')?fn('let adminScopeEpoch=','const companyName='):'';
 const queue=[],writes=[],toasts=[],node=()=>({value:'',textContent:'',classList:{remove(){}},close(){}});
 const nodes=new Map();const ctx={remote:null,remoteRefreshSequence:0,loadedRemoteCompanyId:'old-company',state:{},SESSION:'session',
  selectedCompany:()=>nodes.get('companySelect')?.value||'a',fetch:()=>new Promise(resolve=>queue.push(resolve)),apiBase:()=>'',AbortSignal,
  storageSet:(kind,key,value)=>writes.push(value),storageRemove:()=>{},loadLocal:()=>({}),render(){},tr:x=>x,toast:x=>toasts.push(x),
  refreshRemote:async()=>{assert.equal(ctx.loadedRemoteCompanyId,'');return true;},
  $:id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}};
 vm.createContext(ctx);vm.runInContext(declarations+'\n'+helpers+'\n'+fn('async function connect(email,password)','function setOptions('),ctx);
 const good=token=>({ok:true,json:async()=>({token,user:{role:'user'},companies:[{id:'a',role:'company_admin'}]})});
 const old=ctx.connect('old@example.invalid','synthetic-old');const recent=ctx.connect('new@example.invalid','synthetic-new');
 const [finishOld,finishNew]=queue.splice(0);finishNew(good('new-synthetic'));await recent;finishOld(good('old-synthetic'));await old;
 assert.equal(ctx.remote.token,'new-synthetic');assert.equal(writes.length,1);
 const pending=ctx.connect('late@example.invalid','synthetic-late');ctx.disconnect();queue.shift()(good('late-synthetic'));await pending;assert.equal(ctx.remote,null);assert.equal(writes.length,1);
});
