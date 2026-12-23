import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const dashboard=await readFile(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const oneLine=prefix=>dashboard.split('\n').find(line=>line.startsWith(prefix));
const analytics=dashboard.slice(dashboard.indexOf('let analyticsRequestInFlight'),dashboard.indexOf('function render(){'));
const stubs=['setOptions','renderOverview','renderCompanies','renderStations','renderTracks','renderSources','renderAnnouncements','renderTeam','renderActivity','updateModeLabels'];

function fixture(){
  const nodes=new Map(),requests=[],toasts=[],downloads=[],revoked=[];
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{textContent:'',value:'all',innerHTML:'',dataset:{},removeAttribute(){},classList:{remove(){}}});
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
    api(path,method='GET'){return new Promise(resolve=>requests.push({path,method,resolve}));},
  };
  for(const name of stubs)env[name]=()=>{};
  const view=vm.runInNewContext(analytics+'\n'+oneLine('function render(){')+'\n'+oneLine('async function action(')+'\n({refreshAnalytics,render,action})',env);
  return {env,view,$,exportButton,editButton,requests,toasts,downloads,revoked};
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
  f.$('analyticsStationFilter').value='a';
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
