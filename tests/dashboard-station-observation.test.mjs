import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(process.env.WAYLINE_DASHBOARD_UNDER_TEST||new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>{const start=source.indexOf(a);assert.ok(start>=0,a);return source.slice(start,source.indexOf(b,start));};
const row=(version,company='a',extra={})=>({id:'station-'+company,company_id:company,row_version:String(version),name:'Station '+version,slug:'station-'+company,description:'Synthetic',is_active:true,stream_url:null,is_live:false,...extra});
function fixture(){
 let company='a',epoch=0,role='editor',denied=0;
 const calls=[],nodes=new Map(),remote={token:'synthetic',companies:[{id:'a',name:'A',role:'editor'},{id:'b',name:'B',role:'editor'}]};
 const $=id=>{if(!nodes.has(id))nodes.set(id,{value:company,innerHTML:'',textContent:'',classList:{add(){},remove(){}}});return nodes.get(id);};
 const ctx=vm.createContext({remote,state:{companies:remote.companies,stations:[],tracks:[],sources:[],items:[],announcements:[],members:[],invitations:[],auditLogs:[],analytics:null},loadedRemoteCompanyId:'a',remoteRefreshSequence:0,analyticsDays:7,
 companyName:id=>id,selectedCompany:()=>company,currentRole:()=>role,canEdit:()=>role!=='viewer',canManageMembers:()=>false,apiBase:()=>'',AbortSignal,URL,
 captureRemoteScope:()=>ctx.remote?{connection:ctx.remote,company,epoch,role}:null,
 remoteScopeCurrent:t=>!!t&&t.connection===ctx.remote&&t.company===company&&t.epoch===epoch&&t.role===role,
 accessDenied(){denied++;ctx.remote=null;epoch++;},disconnect(){ctx.remote=null;epoch++;},toast(){},$,tr:k=>k,escape:s=>String(s??''),
 setOptions(){},updateModeLabels(){},render(){ctx.renderStations()},renderOverview(){},renderCompanies(){},renderSources(){},renderActivity(){},renderTeam(){},auditObservation:null,teamObservation:null,beginAnalyticsRead(){return{}},readAnalyticsSnapshot:async()=>null,acceptAnalytics(){},readAnnouncementSnapshot:async()=>({announcements:[]}),readInformationSnapshot:async()=>({items:[]}),
 fetch(path,options){if(path.endsWith('/admin/stations'))return new Promise(resolve=>calls.push({path,options,resolve}));return Promise.resolve({status:200,ok:true,redirected:false,json:async()=>({})});}
 });
 // Extract actual API, station observation helpers, refresh and render paths.
 const stationHelpers=source.includes('let stationReadSequence=')?source.match(/^let stationReadSequence=.*$/m)[0]+'\n'+source.match(/^const stationEditBarriers=.*$/m)[0]+'\n'+part('function beginStationRead(','// Analytics captions'):'';
 vm.runInContext(part('async function api(path','// Announcement rows')+'\n'+stationHelpers+'\n'+part('let announcementReviewWitness=','async function connect(')+'\n'+part('function stationEvidence(','function renderOverview(){')+'\n'+part('function renderStations(){','function updateCategoryFilter()')+'\n'+part('let stationStatusRequestInFlight=','let analyticsRequestInFlight=')+'\nthis.full=refreshRemote;this.poll=refreshStations;',ctx);
 return {ctx,calls,$,poll:()=>ctx.poll(),full:()=>ctx.full(),denied:()=>denied,switchTo(c){company=c;epoch++;ctx.loadedRemoteCompanyId=c;},downgrade(){role='viewer';epoch++;},reply(i,rows,status=200,redirected=false){calls[i].resolve({status,ok:status>=200&&status<300,redirected,json:async()=>({stations:rows})});},versions:()=>Array.from(ctx.state.stations,s=>s.row_version)};
}
test('exact strict station read rejects 202, redirect, malformed and foreign/duplicate rows',async()=>{
 for(const [rows,status,redirected] of [[[row(1)],202,false],[[row(1)],200,true],[[row(1,'b')],200,false],[[row(1),row(2)],200,false],[[row(1,'a',{slug:42})],200,false],[[row(1,'a',{is_live:'true'})],200,false],[[row(1,'a',{row_version:'00'})],200,false]]){
  const f=fixture(),p=f.poll();f.reply(0,rows,status,redirected);await p;
  assert.deepEqual(f.versions(),[]);assert.match(f.$('stationRows').innerHTML,/stationObservationUnavailable/);
  assert.equal(f.calls[0].options.cache,'no-store');assert.equal(f.calls[0].options.redirect,'error');
 }
});
test('new full observation wins over delayed earlier poll',async()=>{
 const f=fixture(),old=f.poll(),fresh=f.full();assert.equal(f.calls.length,2);f.reply(1,[row(2)]);await fresh;f.reply(0,[row(1)]);await old;
 assert.deepEqual(f.versions(),['2']);
});
test('new poll observation wins over delayed earlier full',async()=>{
 const f=fixture(),old=f.full(),fresh=f.poll();assert.equal(f.calls.length,2);f.reply(1,[row(2)]);await fresh;f.reply(0,[row(1)]);await old;
 assert.deepEqual(f.versions(),['2']);
});
test('observed scope ABA does not let old poll block fresh request or old 403 disconnect',async()=>{
 const f=fixture(),old=f.poll();f.switchTo('b');f.switchTo('a');const fresh=f.poll();
 if(f.calls.length===1){f.reply(0,[row(1)],403);await old;await fresh;assert.fail('fresh poll blocked by retired scope');}
 f.reply(1,[row(2)]);await fresh;f.reply(0,[],403);await old;
 assert.equal(f.denied(),0);assert.deepEqual(f.versions(),['2']);
});
test('viewer polling cannot recreate enabled station mutation controls',async()=>{
 const f=fixture();f.downgrade();const p=f.poll();f.reply(0,[row(1)]);await p;
 const html=f.$('stationRows').innerHTML;assert.match(html,/Station 1/);
 assert.doesNotMatch(html,/<button[^>]+data-action="edit-(?:station|stream)"(?![^>]*disabled)[^>]*>/);
});
test('current read failure removes current observation and old denial cannot overwrite successful later full',async()=>{
 const f=fixture(),initial=f.poll();f.reply(0,[row(1)]);await initial;
 const old=f.poll(),fresh=f.full();f.reply(2,[row(2)]);await fresh;f.reply(1,[],403);await old;
 assert.equal(f.denied(),0);assert.deepEqual(f.versions(),['2']);
 const latest=f.poll();f.reply(3,[],503);await latest;
 assert.match(f.$('stationRows').innerHTML,/stationObservationUnavailable/);
 assert.doesNotMatch(f.$('stationRows').innerHTML,/Station 2|data-action="edit-/);
});
test('current station 403 invalidates exactly the current connection; not a silent retry',async()=>{
 const f=fixture(),p=f.poll();f.reply(0,[],403);await p;
 assert.equal(f.denied(),1);assert.equal(f.ctx.remote,null);assert.equal(f.calls.length,1);
});
test('old response JSON delayed across scope and newer read cannot replace fresh rows',async()=>{
 const f=fixture(),old=f.poll();let release;f.calls[0].resolve({status:200,ok:true,redirected:false,json:()=>new Promise(r=>release=r)});
 await new Promise(setImmediate);assert.equal(typeof release,'function');
 f.switchTo('b');f.switchTo('a');const fresh=f.poll();f.reply(1,[row(7)]);await fresh;
 release({stations:[row(1)]});await old;assert.deepEqual(f.versions(),['7']);
});
test('pending full and poll immediately retire old rendered mutation controls',async()=>{
 const f=fixture(),initial=f.poll();f.reply(0,[row(1)]);await initial;
 assert.match(f.$('stationRows').innerHTML,/data-action="edit-station"/);
 const poll=f.poll();assert.doesNotMatch(f.$('stationRows').innerHTML,/data-action="edit-/);
 f.reply(1,[row(2)]);await poll;
 const full=f.full();assert.doesNotMatch(f.$('stationRows').innerHTML,/data-action="edit-/);
 f.reply(2,[row(3)]);await full;assert.match(f.$('stationRows').innerHTML,/Station 3/);
});
test('ordinary full and poll reject both old submitted and contradictory confirmed version after receipt',async()=>{
 for(const mode of ['full','poll'])for(const version of [1,2]){
  const f=fixture(),first=f.poll();f.reply(0,[row(1)]);await first;
  vm.runInContext(`stationEditBarriers.set(remote,new Map([[JSON.stringify(['a','station-a']),{
   submittedVersion:'1',submittedFields:{name:'Station 1'},confirmedVersion:'2',confirmedFields:{name:'Station 2'},verified:null
  }]]))`,f.ctx);
  const p=f[mode]();f.reply(1,[row(version,'a',{name:'Contradictory settings'})]);await p;
  assert.deepEqual(f.versions(),['1']);assert.match(f.$('stationRows').innerHTML,/stationObservationUnavailable/);
  assert.doesNotMatch(f.$('stationRows').innerHTML,/Contradictory settings|data-action="edit-/);
  const q=f.poll();f.reply(2,[row(2)]);await q;assert.deepEqual(f.versions(),['2']);
  assert.match(f.$('stationRows').innerHTML,/Station 2/);
 }
});
