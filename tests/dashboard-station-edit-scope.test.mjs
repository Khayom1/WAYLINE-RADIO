import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const row={id:'station-a',company_id:'a',companyId:'a',row_version:'10',name:'Original',slug:'station-a',is_live:false,description:'Original text',is_active:true,stream_url:null,streamUrl:''};
function fixture({local=false, prompts=['New name','New description','YES']}={}){
 let company='a',epoch=0,role=local?'local_admin':'editor',promptHook=null,generation=0;
 const stationRows={contains:b=>b?.generation===generation&&b?.inRows===true};
 function control(action){
  const controlRow={generation,inRows:true,dataset:{stationId:row.id}};
  const node={generation,inRows:true,disabled:false,dataset:{action,id:row.id},controlRow,
      closest(selector){return selector==='tr'?this.controlRow:null;},get isConnected(){return this.generation===generation;}};

  return node;
 }
 const remote=local?null:{token:'synthetic',companies:[{id:'a',role:'editor'},{id:'b',role:'editor'}]};
 const calls=[],pending=[],messages=[];let saves=0,refreshes=0,denied=0,refreshResult=true,observed={...row};
 const ctx={document:{contains:b=>b?.isConnected===true,querySelectorAll:()=>[]},$:id=>id==='stationRows'?stationRows:{},adminDrawer:{close(){}},canManageMembers:()=>true,refreshStations(){},refreshAnalytics(){},refreshHealth(){},remote,state:{stations:[{...row}]},remoteRefreshSequence:0,loadedRemoteCompanyId:'a',selectedCompany:()=>company,
  get adminScopeEpoch(){return epoch;}, currentRole:()=>role,canEdit:()=>role!=='viewer',tr:k=>k,
  apiBase:()=>'',URL,AbortSignal,toast:v=>messages.push(v),
  prompt(){const value=prompts.shift()??null;promptHook?.();return value;},
  save(){saves++;},accessDenied(){denied++;ctx.remote=null;epoch++;},
  async refreshRemote(){throw Error('Unexpected generic refresh');},renderStations(){},renderOverview(){},renderCompanies(){},captureRemoteScope:()=>ctx.remote?{connection:ctx.remote,company,epoch,role}:null,remoteScopeCurrent:t=>!!t&&t.connection===ctx.remote&&t.company===company&&t.epoch===epoch&&t.role===role,
  fetch(url,options){if(options.method==='GET'){refreshes++;return Promise.resolve({status:refreshResult?200:503,redirected:false,json:async()=>({stations:[observed]})});}calls.push({url,options,body:JSON.parse(options.body)});return new Promise(resolve=>pending.push(resolve));},
  async api(path,method,data){calls.push({url:path,options:{method},body:data});return new Promise(resolve=>pending.push(payload=>resolve(payload.json())));}
 };
 vm.createContext(ctx);
 const start=source.includes('let activeStationEdit=')?source.indexOf('let activeStationEdit='):source.indexOf('async function editStation(id)');
 const finish=source.indexOf(source.includes('let activeTrackEdit=')?'let activeTrackEdit=':'async function editTrack(id)',start);
 const helpers=source.match(/^let stationReadSequence=.*$/m)[0]+'\n'+source.match(/^const stationEditBarriers=.*$/m)[0]+'\n'+source.slice(source.indexOf('function beginStationRead('),source.indexOf('// Analytics captions'));
 const navigation=source.split(String.fromCharCode(10)).find(line=>line.startsWith('function navigate(page)'));
 assert.ok(navigation);
 vm.runInContext('let activePage="stations",stationViewEpoch={};'+helpers+'\nif(remote){const t=beginStationRead();stationObservation={ticket:t,rows:state.stations};}\n'+source.slice(start,finish)+'\n'+navigation+'\nthis.go=navigate;this.edit=editStation;this.stream=typeof editStream==="function"?editStream:null;',ctx);
 return {ctx,calls,pending,messages,counts:()=>[saves,refreshes,denied],edit:(button=control('edit-station'))=>ctx.edit(row.id,button),stream:(button=control('edit-stream'))=>ctx.stream(row.id,button),control,route(page){ctx.go(page);},rerender(){generation++;},
  switchTo(next){company=next;epoch++;ctx.loadedRemoteCompanyId=next;},downgrade(){role='viewer';},onPrompt(fn){promptHook=fn;},refreshFails(){refreshResult=false;},
  receipt(fields,status=200,extra={},getFields=null){if(status===200){observed={...row,row_version:'11',...fields,...getFields};delete observed.companyId;delete observed.streamUrl;observed.is_live=observed.stream_url?null:false;}pending.shift()({status,ok:status>=200&&status<300,redirected:false,json:async()=>({station:{...row,row_version:'11',...fields},...extra})});}
 };
}
test('original station edit cannot be submitted after A-B-A while prompts are open',async()=>{
 const f=fixture();let first=true;f.onPrompt(()=>{if(first){first=false;f.switchTo('b');f.switchTo('a');}});
 const p=f.edit();
 if(f.pending.length)f.receipt({name:'New name',description:'New description'});
 await p;assert.equal(f.calls.length,0);
});
test('foreign and viewer station edit never reaches write',async()=>{
 for(const change of ['foreign','viewer']){
  const f=fixture();if(change==='foreign')f.ctx.state.stations[0].company_id='b';else f.downgrade();
  const p=f.edit();if(f.pending.length)f.receipt({name:'New name'});await p;
  assert.equal(f.calls.length,0);
 }
});
test('stream configuration submits original version and exact scoped PATCH without fallback',async()=>{
 const f=fixture({prompts:['https://radio.invalid/new']});assert.equal(typeof f.ctx.stream,'function');
 const p=f.stream();assert.equal(f.calls.length,1);
 assert.deepEqual(f.calls[0].body,{row_version:'10',stream_url:'https://radio.invalid/new'});
 assert.equal(f.calls[0].options.headers['x-company-id'],'a');assert.equal(f.calls[0].options.redirect,'error');
 f.receipt({stream_url:'https://radio.invalid/new'});await p;
 assert.equal(f.counts()[1],1);assert.deepEqual(f.messages,['stationSettingsSaved']);
});
test('HTTP202 and wrong exact version/company/value are not confirmed, no replay',async()=>{
 for(const [fields,status] of [[{name:'New name',description:'New description'},202],[{name:'New name',description:'New description',row_version:'10'},200],[{name:'New name',description:'New description',company_id:'b'},200],[{name:'Different',description:'New description'},200]]){
  const f=fixture(),p=f.edit();f.receipt(fields,status);await p;
  assert.equal(f.calls.length,1);assert.deepEqual(f.messages,['stationSettingsUnknown']);
 }
});
test('single flight and stale response from prior scope cannot publish or refresh replacement',async()=>{
 const f=fixture(),p=f.edit();await f.edit();assert.equal(f.calls.length,1);
 f.switchTo('b');f.switchTo('a');f.receipt({name:'New name',description:'New description'});await p;
 assert.deepEqual(f.messages,[]);assert.equal(f.counts()[1],0);
});

test('missing version, replaced row and invalid active text cannot write',async()=>{
 for(const mode of ['missing','replaced','invalid']){
  const f=fixture({prompts:['New name','New description',mode==='invalid'?'maybe':'YES']});
  if(mode==='missing')delete f.ctx.state.stations[0].row_version;
  if(mode==='replaced')f.onPrompt(()=>{f.ctx.state.stations=[{...f.ctx.state.stations[0]}];});
  await f.edit();assert.equal(f.calls.length,0);
 }
});
test('409 and refreshed-list failure distinguish exact saved status; permission denial stays current-only',async()=>{
 const f=fixture(),p=f.edit();f.receipt({},409);await p;assert.deepEqual(f.messages,['stationSettingsStale']);assert.equal(f.counts()[1],1);
 const g=fixture();g.refreshFails();const q=g.edit();g.receipt({name:'New name',description:'New description'});await q;assert.deepEqual(g.messages,['stationSettingsRefresh']);
 const h=fixture(),r=h.edit();h.receipt({},403);await r;assert.equal(h.counts()[2],1);assert.equal(h.counts()[1],0);assert.deepEqual(h.messages,[]);
});
test('local mode changes both existing aliases without network and stale local prompt does not edit another company',async()=>{
 const f=fixture({local:true,prompts:['']});f.ctx.state.stations[0].stream_url='https://radio.invalid/old';f.ctx.state.stations[0].streamUrl='https://radio.invalid/old';
 await f.stream();assert.equal(f.ctx.state.stations[0].streamUrl,'');assert.equal(f.ctx.state.stations[0].stream_url,null);assert.equal(f.counts()[0],1);assert.equal(f.calls.length,0);
 const g=fixture({local:true,prompts:['Local name','Local description','NO']});await g.edit();
 assert.equal(g.ctx.state.stations[0].active,false);assert.equal(g.ctx.state.stations[0].is_active,false);assert.equal(g.ctx.state.stations[0].isActive,false);assert.equal(g.calls.length,0);
 const h=fixture({local:true});h.onPrompt(()=>h.switchTo('b'));await h.edit();assert.equal(h.ctx.state.stations[0].name,'Original');assert.equal(h.counts()[0],0);
});

test('unknown or stale result with failed authoritative reload requires a refresh-only click before any new write',async()=>{
 const f=fixture({prompts:['https://radio.invalid/first','https://radio.invalid/second']});f.refreshFails();
 const p=f.stream();f.receipt({},202);await p;assert.equal(f.calls.length,1);
 await f.stream();assert.equal(f.calls.length,1);assert.equal(f.counts()[1],2);
});

test('local demo does not accept local hostnames or literal IPs as public stream URLs',async()=>{
 for(const url of ['https://localhost/stream','https://hidden.local/stream','https://127.0.0.1/stream','https://[::1]/stream']){
  const f=fixture({local:true,prompts:[url]});await f.stream();assert.equal(f.counts()[0],0);assert.equal(f.calls.length,0);assert.deepEqual(f.messages,['stationStreamInvalid']);
 }
});

test('a strict read contradicting the confirmed receipt at the same version cannot authorize a later write',async()=>{
 const f=fixture({prompts:['https://radio.invalid/first','https://radio.invalid/second']});const p=f.stream();
 f.receipt({stream_url:'https://radio.invalid/first'},200,{}, {stream_url:'https://radio.invalid/contradiction'});
 await p;assert.deepEqual(f.messages,['stationSettingsRefresh']);assert.equal(f.ctx.state.stations[0].row_version,'10');
 await f.stream();assert.equal(f.calls.length,1);assert.equal(f.ctx.state.stations[0].row_version,'10');
});

test('ordinary station observation does not clear unknown-write recovery barrier',async()=>{
 const f=fixture({prompts:['https://radio.invalid/first','https://radio.invalid/second']});f.refreshFails();
 const p=f.stream();f.receipt({},202);await p;assert.equal(f.calls.length,1);
 vm.runInContext('acceptStationRead(beginStationRead(), [{...state.stations[0],row_version:"12"}])',f.ctx);
 assert.equal(f.ctx.state.stations[0].row_version,'12');
 await f.stream();
 assert.equal(f.calls.length,1);assert.equal(f.counts()[1],2);
});

test('station prompt cannot continue using a detached same-version rendered control',async()=>{
 for(const kind of ['edit','stream']){
  const f=fixture({prompts:kind==='edit'?['New name','New description','YES']:['https://radio.invalid/new']});
  let prompts=0;f.onPrompt(()=>{prompts++;f.rerender();});
  const p=f[kind]();
  if(f.pending.length)f.receipt(kind==='edit'?{name:'New name',description:'New description'}:{stream_url:'https://radio.invalid/new'});
  await p;assert.equal(f.calls.length,0,kind);assert.equal(prompts,1,kind);
 }
});
test('station can neither start from a detached control nor a disabled or foreign action',async()=>{
 for(const mode of ['detached','disabled','outside','action','id']){
  const f=fixture({prompts:['https://radio.invalid/new']});const b=f.control('edit-stream');
  if(mode==='detached')f.rerender();
  if(mode==='disabled')b.disabled=true;
  if(mode==='outside')b.inRows=false;
  if(mode==='action')b.dataset.action='edit-station';
  if(mode==='id')b.dataset.id='other';
  let prompted=0;f.onPrompt(()=>prompted++);
  const p=f.stream(b);
  if(f.pending.length)f.receipt({stream_url:'https://radio.invalid/new'});
  await p;assert.equal(f.calls.length,0,mode);assert.equal(prompted,0,mode);
 }
});
test('detaching the original control after dispatch keeps exact receipt and recovery settlement',async()=>{
 const f=fixture({prompts:['https://radio.invalid/new']});
 const p=f.stream();assert.equal(f.calls.length,1);
 f.rerender();
 f.receipt({stream_url:'https://radio.invalid/new'});await p;
 assert.equal(f.calls.length,1);assert.deepEqual(f.messages,['stationSettingsSaved']);assert.equal(f.counts()[1],1);
});
test('delegated dashboard click requires a connected, enabled document button',()=>{
 const calls=[],listeners=new Map();
 const ctx=vm.createContext({document:{contains:b=>b.inDocument===true,addEventListener:(name,fn)=>listeners.set(name,fn)},navigate:p=>calls.push(['navigate',p]),action:b=>calls.push(['action',b.dataset.action])});
 const declaration=source.includes('function currentDashboardButton(')?source.slice(source.indexOf('function currentDashboardButton('),source.indexOf('function stationControlCurrent(')):'';
 const raw=source.split(String.fromCharCode(10)).find(line=>line.startsWith("document.addEventListener('click',e=>{const b=e.target"));
 assert.ok(raw);const delegated=raw;
 vm.runInContext(declaration+String.fromCharCode(10)+delegated,ctx);
 const send=b=>listeners.get('click')({target:{closest:()=>b}});
 for(const mode of ['detached','disabled','outside'])send({isConnected:mode!=='detached',disabled:mode==='disabled',inDocument:mode!=='outside',dataset:{page:'stations',action:'edit-station'}});
 assert.deepEqual(calls,[]);
 send({isConnected:true,disabled:false,inDocument:true,dataset:{page:'stations',action:'edit-station'}});
 assert.deepEqual(calls,[['navigate','stations'],['action','edit-station']]);
});

test('a hidden station control cannot begin prompts or writes',async()=>{
 const f=fixture({local:true,prompts:['https://radio.invalid/new']});const button=f.control('edit-stream');
 f.route('library');
 let prompted=0;f.onPrompt(()=>prompted++);
 await f.stream(button);
 assert.equal(prompted,0);assert.equal(f.counts()[0],0);
});
test('same-row presentation ABA while the prompt is open revokes submission',async()=>{
 const f=fixture({local:true,prompts:['https://radio.invalid/new']});let prompted=0;
 f.onPrompt(()=>{prompted++;f.route('library');f.route('stations');});
 await f.stream();
 assert.equal(prompted,1);assert.equal(f.counts()[0],0);
});
test('reparented connected button cannot authorize a different rendered row',async()=>{
 const f=fixture({local:true,prompts:['https://radio.invalid/new']});const button=f.control('edit-stream');
 f.onPrompt(()=>{button.controlRow={...button.controlRow};});
 await f.stream(button);
 assert.equal(f.counts()[0],0);
});
