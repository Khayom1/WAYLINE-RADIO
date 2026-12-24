import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const dashboard=await readFile(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const oneLine=prefix=>dashboard.split('\n').find(line=>line.startsWith(prefix));
const analytics=dashboard.slice(dashboard.indexOf('let analyticsRequestInFlight'),dashboard.indexOf('function render(){'));
const stubs=['setOptions','renderOverview','renderCompanies','renderStations','renderTracks','renderSources','renderAnnouncements','renderTeam','renderActivity','updateModeLabels'];

function fixture(){
  const nodes=new Map(),listeners=new Map(),requests=[],toasts=[],downloads=[],revoked=[];
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{textContent:'',value:'all',innerHTML:'',dataset:{},addEventListener(event,handler){listeners.set(id+":"+event,handler);},removeAttribute(){},classList:{remove(){}}});
    return nodes.get(id);
  };
  const exportButton=$('analyticsExport');
  exportButton.dataset.action='export-analytics';
  const editButton=$('editTrack');
  editButton.dataset.action='edit-track';
  const env={
    $,state:{},remote:{},lang:'tg',activePage:'analytics',company:'alpha',analyticsDays:7,
    selectedCompany:()=>env.company,canEdit:()=>false,canManageMembers:()=>false,canCreateCompany:()=>false,
    escape:String,tr:String,toast:msg=>toasts.push(msg),Blob,Date,
    window:{setTimeout:fn=>fn()},
    URL:{createObjectURL(blob){downloads.push({blob});return 'blob:fixture';},revokeObjectURL(url){revoked.push(url);}},
    document:{hidden:false,documentElement:{},querySelectorAll:sel=>sel==='[data-action]'?[exportButton,editButton]:[],
      body:{appendChild(){}},createElement(){return {click(){downloads.at(-1).filename=this.download;},remove(){}};}},
    api(path,method='GET'){return new Promise((resolve,reject)=>requests.push({path,method,resolve,reject}));},
  };
  for(const name of stubs)env[name]=()=>{};
  env.renderTracks=()=>{};
  const selectors=dashboard.split('\n').filter(line=>line.includes("analyticsRetry').addEventListener")||line.includes("analyticsRange').addEventListener")||line.includes("analyticsStationFilter').addEventListener")).join('\n');
  const view=vm.runInNewContext(analytics+'\n'+oneLine('function render(){')+'\n'+oneLine('async function action(')+'\n'+selectors+'\n({refreshAnalytics,render,action})',env);
  const change=(id,value)=>{$(id).value=value;listeners.get(id+":change")({target:$(id)});};
  return {env,view,$,exportButton,editButton,requests,toasts,downloads,revoked,change,retry:()=>listeners.get("analyticsRetry:click")()};
}

test('full dashboard render keeps unavailable export disabled and permits scoped Viewer CSV when data arrives',async()=>{
  const f=fixture();
  f.view.render();
  assert.equal(f.exportButton.disabled,true);
  assert.equal(f.editButton.disabled,true);
  const pending=f.view.refreshAnalytics();
  f.view.render();
  assert.equal(f.exportButton.disabled,true);
  await f.view.action(f.exportButton);
  assert.equal(f.downloads.length,0);

  const label='Радиои "Кӯҳ", Душанбе';
  const row=(id,name,sessions)=>({id,name,sessions,active_listeners:0,listening_seconds:60,average_session_seconds:30,sessions_24h:1});
  f.requests[0].resolve({stations:[row('a',label,2),row('b','Different station',9)],daily:[{day:'2026-12-23',station_id:'a',station_name:label,sessions:2,listening_seconds:60},{day:'2026-12-23',station_id:'b',station_name:'Different station',sessions:9,listening_seconds:30}]});
  await pending;
  f.change('analyticsStationFilter','a');
  f.view.render();
  assert.equal(f.exportButton.disabled,false);
  assert.equal(f.editButton.disabled,true);
  await f.view.action(f.exportButton);
  assert.equal(f.downloads.length,1);
  assert.match(f.downloads[0].filename,/^wayline-audience-analytics-7-days-\d{4}-\d{2}-\d{2}\.csv$/);
  const bytes=Buffer.from(await f.downloads[0].blob.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0,3)],[239,187,191]);
  const csv=bytes.toString('utf8');
  assert.match(csv,/"Радиои ""Кӯҳ"", Душанбе","2","0","60","30","1"\r\n/);
  assert.match(csv,/"2026-12-23","Радиои ""Кӯҳ"", Душанбе","2","60"/);
  assert.doesNotMatch(csv,/Different station/);
  assert.deepEqual(f.revoked,['blob:fixture']);
  f.env.company='beta';
  f.view.render();
  assert.equal(f.exportButton.disabled,true);
  await f.view.action(f.exportButton);
  assert.equal(f.downloads.length,1);
  assert.deepEqual(f.requests.map(x=>x.method),['GET']);
});


function stats(a,b){
  const stations=[];
  if(a!==null)stations.push({id:'a',name:'Station A',sessions:a,listening_seconds:0});
  if(b!==null)stations.push({id:'b',name:'Station B',sessions:b,listening_seconds:0});
  return {stations,daily:stations.map(s=>({station_id:s.id,station_name:s.name,day:'2026-12-23',sessions:s.sessions,listening_seconds:0}))};
}
const settle=()=>new Promise(setImmediate);

test('switching periods retains a chosen station and does not widen the CSV',async()=>{
  const f=fixture(),first=f.view.refreshAnalytics();
  f.requests[0].resolve(stats(2,9));await first;
  f.change('analyticsStationFilter','a');
  f.change('analyticsRange','14');
  assert.equal(f.exportButton.disabled,true);
  f.requests[1].resolve(stats(3,7));await settle();
  assert.equal(f.$('analyticsStationFilter').value,'a');
  assert.equal(f.$('analyticsSessions').textContent,'3');
  assert.doesNotMatch(f.$('analyticsDailyRows').innerHTML,/Station B/);
  await f.view.action(f.exportButton);
  const csv=await f.downloads[0].blob.text();
  assert.match(csv,/Station A/); assert.doesNotMatch(csv,/Station B/);
  assert.match(csv,/"Summary period","Rolling 14 days from query time"/);
  assert.match(csv,/"Daily period","14 UTC calendar dates including today"/);
});

test('missing station requires an explicit new choice instead of exporting all stations',async()=>{
  const f=fixture(),first=f.view.refreshAnalytics();
  f.requests[0].resolve(stats(2,9));await first;
  f.change('analyticsStationFilter','a');
  f.change('analyticsRange','14');
  f.requests[1].resolve(stats(null,7));await settle();
  assert.equal(f.$('analyticsStatus').textContent,'analyticsStationUnavailable');
  assert.equal(f.exportButton.disabled,true);
  await f.view.action(f.exportButton);
  assert.equal(f.downloads.length,0);
  f.change('analyticsStationFilter','all');
  assert.equal(f.$('analyticsSessions').textContent,'7');
  assert.equal(f.exportButton.disabled,false);
});

test('a stale response cannot reset station intent, but a new company or connection does',async()=>{
  const f=fixture(),first=f.view.refreshAnalytics();
  f.requests[0].resolve(stats(2,9));await first;
  f.change('analyticsStationFilter','a');
  f.change('analyticsRange','14');f.change('analyticsRange','30');
  f.requests[1].resolve(stats(null,70));await settle();
  assert.equal(f.exportButton.disabled,true);
  f.requests[2].resolve(stats(4,7));await settle();
  assert.equal(f.$('analyticsStationFilter').value,'a');
  assert.equal(f.$('analyticsSessions').textContent,'4');

  f.env.company='beta';
  const pending=f.view.refreshAnalytics();
  f.requests[3].resolve(stats(2,8));await pending;
  assert.equal(f.$('analyticsStationFilter').value,'all');
  assert.equal(f.$('analyticsSessions').textContent,'10');

  f.change('analyticsStationFilter','a');
  f.env.remote={};
  const reconnect=f.view.refreshAnalytics();
  f.requests[4].resolve(stats(1,6));await reconnect;
  assert.equal(f.$('analyticsStationFilter').value,'all');
  assert.equal(f.$('analyticsSessions').textContent,'7');
});

test('a failed new period and successful explicit retry preserve the same selected station',async()=>{
  const f=fixture(),first=f.view.refreshAnalytics();
  f.requests[0].resolve(stats(2,9));await first;
  f.change('analyticsStationFilter','a');
  f.change('analyticsRange','14');
  f.requests[1].reject(new Error('synthetic refresh failure'));await settle();
  assert.equal(f.$('analyticsStatus').textContent,'analyticsFailed');
  assert.equal(f.exportButton.disabled,true);
  f.retry();
  f.requests[2].resolve(stats(5,8));await settle();
  assert.equal(f.$('analyticsStationFilter').value,'a');
  assert.equal(f.$('analyticsSessions').textContent,'5');
  assert.equal(f.exportButton.disabled,false);
});

test('CSV labels the rolling summary and UTC calendar trend without changing the reported metrics',async()=>{
  const f=fixture(),first=f.view.refreshAnalytics();
  f.requests[0].resolve({
    stations:[{id:'a',name:'Station A',sessions:3,active_listeners:1,listening_seconds:900,average_session_seconds:300,sessions_24h:2}],
    daily:[{station_id:'a',station_name:'Station A',day:'2026-12-23',sessions:2,listening_seconds:600}]
  });
  await first;
  // The rolling window can include sessions before the first UTC calendar day.
  assert.equal(f.$('analyticsSessions').textContent,'3');
  assert.match(f.$('analyticsDailyRows').innerHTML,/<td>2<\/td>/);
  await f.view.action(f.exportButton);
  const csv=await f.downloads[0].blob.text();
  assert.match(csv,/"Summary period","Rolling 7 days from query time"/);
  assert.match(csv,/"Daily period","7 UTC calendar dates including today"/);
  assert.match(csv,/"Duration attribution","Full completed session duration assigned to its start date"/);
  assert.match(csv,/"Active listeners","Estimated from recent heartbeats with local fallback"/);
  assert.match(csv,/"Connection definition","New records start at first server-forwarded payload; historical rows may include empty connections. Not unique people or confirmed playback."/);
  assert.match(csv,/"Station A","3","1","900","300","2"/);
  assert.match(csv,/"2026-12-23","Station A","2","600"/);
});
