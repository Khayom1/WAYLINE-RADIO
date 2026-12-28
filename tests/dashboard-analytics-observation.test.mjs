import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j);};
const fixture=()=>{
 let company='a',epoch=0,role='viewer',requests=[],downloads=[],messages=[],nodes=new Map();
 const make=id=>({id,value:id==='analyticsStationFilter'?'all':'',textContent:'',innerHTML:'',disabled:false});
 const $=id=>{if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id)};
 const ctx={remote:{id:'synthetic',token:'synthetic-token'},loadedRemoteCompanyId:'a',state:{analytics:null},analyticsDays:7,activePage:'analytics',
  $ , tr:x=>x,escape:x=>String(x??''),captureRemoteScope:()=>({connection:ctx.remote,company,epoch,role}),
  sameAdminScope:(a,b)=>!!a&&!!b&&a.connection===b.connection&&a.company===b.company&&a.epoch===b.epoch&&a.role===b.role,
  remoteScopeCurrent:t=>ctx.sameAdminScope(t,ctx.captureRemoteScope()),apiBase:()=>'',AbortSignal,
  accessDenied:()=>{ctx.remote=null;ctx.renderAnalytics();},fetch:(path,options)=>new Promise((resolve,reject)=>requests.push({path,options,resolve:(payload,status=200,redirected=false)=>resolve({status,redirected,json:async()=>payload}),reject})),
  toast:x=>messages.push(x),Blob,URL:class {static createObjectURL(blob){downloads.push({blob});return 'blob:test'}static revokeObjectURL(){}},
  document:{hidden:false,body:{appendChild(){}},createElement(){return {click(){downloads.at(-1).filename=this.download},remove(){}}}},
  window:{setTimeout(){}},Date};
 vm.createContext(ctx);vm.runInContext(slice('let analyticsRangeEpoch=','// A failed or superseded render')+slice('let analyticsRequestInFlight=','function render(){'),ctx);
 const response=(days=7,n=12)=>({days,stations:[{id:'a-station',name:'synthetic',sessions:n,active_listeners:0,listening_seconds:'120',average_session_seconds:10,sessions_24h:0}],daily:Array.from({length:days},(_,i)=>({station_id:'a-station',station_name:'synthetic',day:new Date(Date.UTC(2026,11,27-days+1+i)).toISOString().slice(0,10),sessions:i===days-1?n:0,listening_seconds:i===days-1?'120':'0'}))});
 const seed=(days=7,n=12)=>{assert.equal(ctx.acceptAnalytics(ctx.beginAnalyticsRead(),response(days,n)),true);ctx.renderAnalytics();};
 return {ctx,$,requests,downloads,messages,response,seed,switchTo:id=>{company=id;epoch++;ctx.loadedRemoteCompanyId=id;ctx.renderAnalytics();},downgrade:()=>{role='editor';epoch++;ctx.renderAnalytics();}};
};
const tick=()=>new Promise(setImmediate);
test('seven-day data cannot export under newly selected 30-day label before exact response',async()=>{
 const f=fixture();f.seed();assert.equal(f.$('analyticsSessions').textContent,'12');f.ctx.exportAnalyticsCsv();assert.match(f.downloads[0].filename,/-7-days-/);
 f.ctx.changeAnalyticsRange(30);assert.equal(f.$('analyticsSessions').textContent,'—');assert.equal(f.$('analyticsExport').disabled,true);
 f.ctx.exportAnalyticsCsv();assert.equal(f.downloads.length,1);assert.equal(f.requests.length,1);
 f.requests[0].resolve(f.response(30,42));await tick();
 assert.equal(f.$('analyticsSessions').textContent,'42');assert.equal(f.$('analyticsExport').disabled,false);
 f.ctx.exportAnalyticsCsv();assert.equal(f.downloads.length,2);assert.match(f.downloads[1].filename,/-30-days-/);assert.match(await f.downloads[1].blob.text(),/"42"/);
});
test('range ABA and tenant ABA never render an earlier observation or export',async()=>{
 for(const mutate of ['range','tenant']){
  const f=fixture(),pending=f.ctx.refreshAnalytics();
  if(mutate==='range'){f.ctx.changeAnalyticsRange(30);f.ctx.changeAnalyticsRange(7);}
  else {f.switchTo('b');f.ctx.refreshAnalytics();f.switchTo('a');f.ctx.refreshAnalytics();}
  f.requests[0].resolve(f.response(7,99));await pending;await tick();
  assert.equal(f.ctx.currentAnalytics(),null);f.ctx.exportAnalyticsCsv();assert.equal(f.downloads.length,0);
  assert.equal(f.requests.length,2);f.requests[1].resolve(f.response(7,6));await tick();
  assert.equal(f.$('analyticsSessions').textContent,'6');
 }
});
test('newer full-refresh witness wins and former request failure cannot erase it',async()=>{
 const f=fixture(),pending=f.ctx.refreshAnalytics();const full=f.ctx.beginAnalyticsRead();
 assert.equal(f.ctx.acceptAnalytics(full,f.response(7,17)),true);f.ctx.renderAnalytics();
 f.requests[0].reject(Error('stale'));await pending;
 assert.equal(f.$('analyticsSessions').textContent,'17');assert.equal(f.ctx.currentAnalytics().stations[0].sessions,17);
});
test('same-scope invalid range or malformed metrics are unavailable, not zero or exported',async()=>{
 for(const mutate of [d=>{d.days=14},d=>{d.stations[0].sessions='NaN'},d=>{d.daily[0].station_id='unknown'},d=>{d.daily.push({...d.daily[0]})}]){
  const f=fixture();f.seed();const pending=f.ctx.refreshAnalytics(),bad=f.response();mutate(bad);
  f.requests[0].resolve(bad);await pending;
  assert.equal(f.$('analyticsSessions').textContent,'—');assert.equal(f.$('analyticsStatus').textContent,'analyticsUnavailable');
  assert.equal(f.$('analyticsExport').disabled,true);f.ctx.exportAnalyticsCsv();assert.equal(f.downloads.length,0);
 }
});
test('ordinary exact empty result is a true zero; scope downgrade revokes old view',()=>{
 const f=fixture(),ticket=f.ctx.beginAnalyticsRead();assert.equal(f.ctx.acceptAnalytics(ticket,{days:7,stations:[],daily:[]}),true);
 f.ctx.renderAnalytics();assert.equal(f.$('analyticsSessions').textContent,'0');assert.equal(f.$('analyticsExport').disabled,true);
 f.seed();f.downgrade();assert.equal(f.$('analyticsSessions').textContent,'—');assert.equal(f.ctx.currentAnalytics(),null);
});

test('only exact HTTP 200 nonredirected no-store scoped reads can admit data',async()=>{
 for(const [status,redirected] of [[202,false],[206,false],[200,true]]){
  const f=fixture(),p=f.ctx.refreshAnalytics();
  assert.equal(f.requests[0].options.cache,'no-store');assert.equal(f.requests[0].options.redirect,'error');
  assert.equal(f.requests[0].options.headers['x-company-id'],'a');
  f.requests[0].resolve(f.response(),status,redirected);await p;
  assert.equal(f.ctx.currentAnalytics(),null);assert.equal(f.$('analyticsExport').disabled,true);
 }
});

// This endpoint emits a complete N-day UTC date × station grid even for zero rows.
test('partial, impossible and inconsistent daily date grids cannot render or export as complete',async()=>{
 const extra=(d)=>{d.stations.push({...d.stations[0],id:'b-station',name:'other'});d.daily.push(...d.daily.map(r=>({...r,station_id:'b-station',station_name:'other'})));};
 for(const mutate of [d=>{d.daily.pop()},d=>{d.daily[3].day='2026-02-30'},d=>{d.daily[0].day='2026-12-19'},d=>{extra(d);d.daily.at(-1).day='2026-12-20'},d=>{extra(d);d.daily.at(-1).station_name='renamed'},d=>{d.stations[0].id='all';d.daily.forEach(r=>r.station_id='all')},d=>{extra(d);d.stations[0].listening_seconds=Number.MAX_SAFE_INTEGER;d.stations[1].listening_seconds=1}]){
  const f=fixture();f.seed();const p=f.ctx.refreshAnalytics(),data=f.response();mutate(data);f.requests[0].resolve(data);await p;
  assert.equal(f.ctx.currentAnalytics(),null);assert.equal(f.$('analyticsSessions').textContent,'—');assert.equal(f.$('analyticsExport').disabled,true);f.ctx.exportAnalyticsCsv();assert.equal(f.downloads.length,0);
 }
});
test('complete UTC grid accepts zero buckets, leap day and unequal rolling summary versus daily totals',async()=>{
 const f=fixture(),data=f.response(7,100);data.daily=data.daily.map((r,i)=>({...r,day:new Date(Date.UTC(2028,1,25+i)).toISOString().slice(0,10),sessions:0,listening_seconds:'0'}));
 const t=f.ctx.beginAnalyticsRead();assert.equal(f.ctx.acceptAnalytics(t,data),true);f.ctx.renderAnalytics();assert.equal(f.$('analyticsSessions').textContent,'100');assert.equal(f.$('analyticsExport').disabled,false);f.ctx.exportAnalyticsCsv();const csv=await f.downloads[0].blob.text();assert.match(csv,/2028-02-29/);assert.match(csv,/UTC calendar dates/);assert.match(csv,/rolling server period/);assert.match(csv,/not unique people/);
});
