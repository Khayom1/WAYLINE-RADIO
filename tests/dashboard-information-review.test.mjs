import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j);};
function fixture({remoteMode=false,answers=['tg title','tg body','ru title','ru body'],move=null,response=null,confirmation=true,witness=true,refreshOK=true,refreshHeld=false,readResponse=null}={}){
 let company='tenant-a',epoch=4,role=remoteMode?'editor':'local_admin',seq=8,ready=witness,prompts=0,confirmations=0,viewEpoch={},page='information';
 let releaseRefresh;const refreshDone=new Promise(r=>{releaseRefresh=r;});
 const connection=remoteMode?{token:'fixture'}:null;
 const item={id:'fixture-info',companyId:company,company_id:company,row_version:'9',status:'pending',original_language:'en',title:'Original title',body:'Original body',title_original:'Original title',body_original:'Original body',title_tg:'old tg title',body_tg:'old tg body',title_ru:'old ru title',body_ru:'old ru body',title_en:'old en title',body_en:'old en body'};
 const state={items:[item]},before=structuredClone(item),calls=[],messages=[];
 const button={dataset:{action:'approve-info',id:item.id,informationVersion:'9'},disabled:false,isConnected:true,closest:()=>currentRow};const row={contains:b=>b===button},otherRow={contains:b=>b===button};let currentRow=row;const list={contains:b=>b===button||b===row||b===otherRow};
 const ctx={state,remote:connection,selectedCompany:()=>company,currentRole:()=>role,canEdit:()=>role!=='viewer',canManageMembers:()=>false,
  get adminScopeEpoch(){return epoch;},get loadedRemoteCompanyId(){return company;},get remoteRefreshSequence(){return seq;},get informationReviewPendingSequence(){return null;},
  get informationReviewWitness(){return ready?{ticket:{connection,company,epoch,role},sequence:seq,rows:state.items}:null;},captureRemoteScope:()=>({connection,company,epoch,role}),remoteScopeCurrent:t=>t?.connection===connection&&t.company===company&&t.epoch===epoch&&t.role===role,
  get activePage(){return page;},get stationViewEpoch(){return viewEpoch;},$:id=>id==='informationList'?list:null,currentDashboardButton:b=>b===button&&b.isConnected&&!b.disabled,apiBase:()=>'',AbortSignal, tr:k=>k,toast:v=>messages.push(v),
  prompt(){const i=prompts++;if(i===0)move?.({switchCompany:()=>{company='tenant-b';epoch++;},rotate:()=>epoch++,replace:()=>state.items=[{...item}],detach:()=>button.isConnected=false,navigateABA:()=>{page='library';viewEpoch={};page='information';viewEpoch={};},reparent:()=>{currentRow=otherRow}});return answers[i]??null;},
  confirm(){confirmations++;return confirmation;}, save(){calls.push({save:true});}, api(path,method,payload){calls.push({path,method,payload});return Promise.resolve({});},
  async fetch(path,options){if(options.method==='GET'){calls.push({path,method:options.method,company:options.headers['x-company-id'],cache:options.cache,redirect:options.redirect});return readResponse?readResponse(item):{status:200,redirected:false,json:async()=>({items:[item]})};}const payload=JSON.parse(options.body);calls.push({path,method:options.method,payload,company:options.headers['x-company-id'],cache:options.cache,redirect:options.redirect});const exact={item:{...item,...payload,row_version:'10'}};return response?response(exact):{status:200,redirected:false,json:async()=>exact};},
  async refreshRemote(){calls.push({refresh:true});seq++;state.items=state.items.map(x=>({...x}));if(refreshHeld)await refreshDone;return refreshOK;},accessDenied(){calls.push({denied:true});}
 };
 const pre=source.includes('const informationReviewBarriers=')?slice('const informationReviewBarriers=','async function action('):'';
 vm.createContext(ctx);vm.runInContext((source.includes('const informationTextKeys=')?slice('const informationTextKeys=','// One monotonic request identity'):'')+pre+slice('async function action(','document.addEventListener(\'click\''),ctx);
 return {ctx,item,before,state,calls,messages,button,releaseRefresh,moveScope:()=>{company='tenant-b';epoch++;},get prompts(){return prompts;},get confirmations(){return confirmations;},run:()=>ctx.action(button)};
}
test('cancelled translation immediately stops and never changes demo row or shared request',async()=>{
 for(const remoteMode of [false,true]){const f=fixture({remoteMode,answers:['new tg title',null,'later ru title','later ru body']});await f.run();assert.equal(f.prompts,2);assert.deepEqual(f.item,f.before);assert.equal(f.calls.length,0);}
});
test('complete translated proposal writes only once after explicit confirmation, preserving source text',async()=>{
 for(const remoteMode of [false,true]){const f=fixture({remoteMode});await f.run();assert.equal(f.prompts,4);assert.equal(f.confirmations,1);if(remoteMode){assert.equal(f.calls.length,2);assert.equal(f.calls[0].payload.row_version,'9');assert.equal(f.calls[0].payload.title_en,'Original title');assert.equal(f.calls[0].payload.body_en,'Original body');assert.equal(f.calls[0].cache,'no-store');assert.equal(f.calls[0].redirect,'error');}else{assert.equal(f.calls.length,1);assert.equal(f.item.status,'approved');assert.equal(f.item.title_en,'Original title');}}
 const cancelled=fixture({confirmation:false});await cancelled.run();assert.deepEqual(cancelled.item,cancelled.before);assert.equal(cancelled.calls.length,0);
});
test('scope, row identity or detached review control revocation during translation grants no shared mutation',async()=>{
 for(const move of [m=>m.switchCompany(),m=>m.rotate(),m=>m.replace(),m=>m.detach(),m=>m.navigateABA(),m=>m.reparent()]){const f=fixture({remoteMode:true,move});await f.run();assert.equal(f.calls.length,0);assert.deepEqual(f.item,f.before);}
});
test('information approval accepts only exact 200 receipt and unknown action reloads before another proposal',async()=>{
 for(const response of [()=>({status:202,redirected:false,json:async()=>({})}),()=>({status:200,redirected:false,json:async()=>({})}),p=>({status:200,redirected:false,json:async()=>({item:{...p.item,row_version:'9'}})}),p=>({status:200,redirected:false,json:async()=>({item:{...p.item,body_ru:'other'}})})]){
  const f=fixture({remoteMode:true,response});await f.run();assert.equal(f.calls.length,1);assert.equal(f.messages.at(-1),'infoReviewUnknown');await f.run();assert.equal(f.prompts,4);assert.deepEqual(f.calls[1],{refresh:true});
 }
});

test('review read requires exact scoped nonredirected 200, valid versions and distinct company rows',async()=>{
 const good=fixture({remoteMode:true});const payload=await good.ctx.readInformationSnapshot(good.ctx.captureRemoteScope(),8);assert.equal(payload.items[0].id,'fixture-info');assert.equal(good.calls[0].cache,'no-store');assert.equal(good.calls[0].redirect,'error');
 for(const readResponse of [i=>({status:206,redirected:false,json:async()=>({items:[i]})}),i=>({status:200,redirected:true,json:async()=>({items:[i]})}),i=>({status:200,redirected:false,json:async()=>({items:[i,{...i}]})}),i=>({status:200,redirected:false,json:async()=>({items:[{...i,company_id:'tenant-b'}]})}),i=>({status:200,redirected:false,json:async()=>({items:[{...i,row_version:'9\n'}]})}),i=>({status:200,redirected:false,json:async()=>({items:[{...i,title_tg:null}]})})]){
  const f=fixture({remoteMode:true,readResponse});await assert.rejects(f.ctx.readInformationSnapshot(f.ctx.captureRemoteScope(),8));
 }
 let resolve;const f=fixture({remoteMode:true,readResponse:()=>new Promise(r=>{resolve=r})});const pending=f.ctx.readInformationSnapshot(f.ctx.captureRemoteScope(),8);f.moveScope();resolve({status:403,redirected:false,json:async()=>({})});await assert.rejects(pending,e=>e.stale===true);assert.equal(f.calls.length,1);
});
test('reject is explicit no-translation action, stale list requires read-only recovery, oversized translation is refused',async()=>{
 for(const remoteMode of [false,true]){const f=fixture({remoteMode});f.button.dataset.action='reject-info';await f.run();assert.equal(f.prompts,0);assert.equal(f.confirmations,1);if(remoteMode){assert.equal(f.calls[0].payload.status,'rejected');assert.deepEqual(Object.keys(f.calls[0].payload).sort(),['row_version','status']);}else assert.equal(f.item.status,'rejected');}
 const stale=fixture({remoteMode:true,witness:false});await stale.run();assert.deepEqual(stale.calls,[{refresh:true}]);assert.equal(stale.prompts,0);
 const oversized=fixture({answers:['x'.repeat(501),'body','title','body']});await oversized.run();assert.deepEqual(oversized.item,oversized.before);assert.equal(oversized.calls.length,0);assert.equal(oversized.prompts,1);
});
test('exact receipt distinguishes failed refresh and keeps one active lease through successful or conflict refresh',async()=>{
 const failed=fixture({remoteMode:true,refreshOK:false});await failed.run();assert.equal(failed.messages.at(-1),'infoReviewSavedRefresh');
 for(const response of [null,()=>({status:409,redirected:false,json:async()=>({})})]){const f=fixture({remoteMode:true,response,refreshHeld:true});const first=f.run();await new Promise(setImmediate);assert.deepEqual(f.calls.at(-1),{refresh:true});const prompts=f.prompts;await f.run();assert.equal(f.prompts,prompts);assert.equal(f.calls.length,2);f.releaseRefresh();await first;}
});
