import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('admin navigation exposes an audience analytics page and accessible metric table', () => {
  assert.match(html, /data-page="analytics"/);
  assert.match(html, /id="analytics"/);
  assert.match(html, /id="analyticsRows"/);
  assert.match(html, /id="analyticsActive"/);
});

test('dashboard loads company-scoped analytics from the API and renders translated metrics', () => {
  assert.match(dashboard, /api\('\/api\/v1\/admin\/analytics\?days='\+days\)/);
  assert.match(dashboard, /view\.data=result/);
  assert.match(dashboard, /function renderAnalytics\(\)/);
  assert.match(dashboard, /active_listeners/);
  for (const language of ['Audience analytics','Аналитика аудитории','Таҳлили шунавандагон']) assert.ok(dashboard.includes(language));
});

test('audience analytics refresh only while the analytics page is visible and selected', () => {
  assert.match(dashboard, /if\(page==='analytics'&&remote\)refreshAnalytics\(\)/);
  assert.match(dashboard, /window\.setInterval\(\(\)=>\{if\(remote&&activePage==='analytics'&&!document\.hidden\)refreshAnalytics\(\);\},15000\)/);
  assert.match(dashboard, /if\(!document\.hidden&&remote\)\{if\(activePage==='analytics'\)refreshAnalytics\(\);/);
  assert.match(dashboard, /analyticsRequestInFlight/);
});

test('audience analytics can be exported as formula-safe CSV by read-only viewers', () => {
  assert.match(html, /data-action="export-analytics"/);
  assert.match(dashboard, /function exportAnalyticsCsv\(\)/);
  assert.match(dashboard, /const safe=\/\^\\s\*\[=\+\\-@\]\/\.test\(raw\)/);
  assert.match(dashboard, /a!=='export-analytics'&&!canEdit\(\)/);
  assert.match(dashboard, /URL\.revokeObjectURL\(url\)/);
});

test('analytics range selector requests bounded 7, 14 and 30 day windows and labels CSV exports', () => {
  assert.match(html, /id="analyticsRange"/);
  for (const value of ['7','14','30']) assert.match(html, new RegExp('option value="'+value+'"'));
  assert.match(dashboard, /analyticsDays=\[7,14,30\]\.includes\(value\)\?value:7/);
  assert.match(dashboard, /wayline-audience-analytics-'\+analyticsDays\+'-days-/);
});

test('analytics station filter scopes summary metrics and CSV export to the selected station', () => {
  assert.match(html, /id="analyticsStationFilter"/);
  assert.match(dashboard, /function filteredAnalyticsStations\(\)/);
  assert.match(dashboard, /all\.filter\(s=>s\.id===selected\)/);
  assert.match(dashboard, /const stations=filteredAnalyticsStations\(\)/);
  assert.match(dashboard, /analyticsStationFilter'\)\.addEventListener\('change',chooseAnalyticsStation/);
});

test('analytics renders and exports a station-filtered daily listening trend', () => {
  assert.match(html, /id="analyticsDailyRows"/);
  assert.match(html, /data-i18n="dailyTrend"/);
  assert.match(dashboard, /data\?\.daily/);
  assert.match(dashboard, /item\.station_id===selectedStation/);
  assert.match(dashboard, /\['Daily trend'\]/);
});


test('analytics discards stale responses and queues a refresh when company or range changes', () => {
  assert.match(dashboard, /const connection=remote,company=selectedCompany\(\),days=analyticsDays/);
  assert.match(dashboard, /currentAnalyticsView\(\)!==view/);
  assert.match(dashboard, /view\.connection===remote&&view\.company===selectedCompany\(\)&&view\.days===analyticsDays/);
  assert.match(dashboard, /analyticsRefreshPending/);
});


test('full company refresh does not overwrite analytics for a newer selected range', () => {
  assert.match(dashboard, /requestedCompany=selectedCompany\(\);if\(activePage==='analytics'&&!document\.hidden\)void refreshAnalytics\(\)/);
  assert.doesNotMatch(dashboard.split('\n').find(line=>line.startsWith('async function refreshRemote()')), /admin\/analytics|state\.analytics/);
});

function analyticsFixture() {
  const nodes = new Map(), listeners = new Map(), requests = [];
  const $ = id => {
    if (!nodes.has(id)) nodes.set(id, {value:'all',textContent:'',innerHTML:'',hidden:false,disabled:false,addEventListener(event,handler){listeners.set(id+':'+event,handler);}});
    return nodes.get(id);
  };
  const env = {
    $,state:{analytics:null},remote:{},activePage:'analytics',document:{hidden:false},company:'a',
    selectedCompany:()=>env.company,escape:String,tr:String,toast(){},
    api(path,method='GET'){
      return new Promise((resolve,reject)=>requests.push({path,method,company:env.company,resolve,reject}));
    },
  };
  const start=dashboard.indexOf('let analyticsRequestInFlight');
  const end=dashboard.indexOf('function render(){',start);
  assert.ok(start>=0&&end>start);
  const range=dashboard.split('\n').find(line=>line.includes("analyticsRange').addEventListener"));
  const retry=dashboard.split('\n').find(line=>line.includes("analyticsRetry').addEventListener"))||'';
  const refresh=vm.runInNewContext('let analyticsDays=7;function renderTracks(){}\n'+dashboard.slice(start,end)+'\n'+range+'\n'+retry+'\nrefreshAnalytics',env);
  return {env,$,listeners,requests,refresh,range:value=>listeners.get('analyticsRange:change')({target:{value}})};
}
const waitAnalytics=()=>new Promise(setImmediate);
const analyticsData=(name,sessions=4)=>({stations:[{id:'fixture',name,sessions}],daily:[]});

test('loading and rejected analytics are not empty results; Viewer retry only fetches the selected company', async () => {
  const f=analyticsFixture(),op=f.refresh();
  assert.equal(f.$('analyticsStatus').textContent,'analyticsLoading');
  assert.equal(f.$('analyticsSessions').textContent,'—');
  f.requests[0].reject(new Error('fixture failure'));await op;
  assert.equal(f.$('analyticsStatus').textContent,'analyticsFailed');
  assert.doesNotMatch(f.$('analyticsRows').innerHTML,/noAnalytics/);
  assert.equal(f.$('analyticsRetry').hidden,false);
  f.listeners.get('analyticsRetry:click')();
  assert.equal(f.$('analyticsRetry').disabled,true);
  assert.deepEqual(f.requests.map(r=>[r.method,r.company,r.path]),Array(2).fill(['GET','a','/api/v1/admin/analytics?days=7']));
  f.requests[1].resolve({stations:[],daily:[]});await waitAnalytics();
  assert.equal(f.$('analyticsStatus').textContent,'');
  assert.match(f.$('analyticsRows').innerHTML,/noAnalytics/);
  assert.equal(f.$('analyticsSessions').textContent,'0');
  assert.equal(f.$('analyticsRetry').hidden,true);
});

test('same-scope refresh failure retains previous totals and labels them as saved results', async () => {
  const f=analyticsFixture(), first=f.refresh();
  f.requests[0].resolve(analyticsData('last-good'));await first;
  const refresh=f.refresh();f.requests[1].reject(new Error('fixture failure'));await refresh;
  assert.equal(f.$('analyticsStatus').textContent,'analyticsRefreshFailed');
  assert.match(f.$('analyticsRows').innerHTML,/last-good/);
  assert.equal(f.$('analyticsSessions').textContent,'4');
  assert.equal(f.$('analyticsExport').disabled,false);
});

test('a company and range change hides prior rows and ignores an old failure before the queued request', async () => {
  const f=analyticsFixture(), first=f.refresh();
  f.requests[0].resolve(analyticsData('alpha-7'));await first;
  const old=f.refresh();
  f.env.company='b';f.range('14');
  assert.doesNotMatch(f.$('analyticsRows').innerHTML,/alpha-7/);
  assert.equal(f.$('analyticsExport').disabled,true);
  assert.equal(f.$('analyticsStatus').textContent,'analyticsLoading');
  f.requests[1].reject(new Error('stale fixture failure'));await old;
  assert.deepEqual(f.requests.map(r=>[r.company,r.path]),[['a','/api/v1/admin/analytics?days=7'],['a','/api/v1/admin/analytics?days=7'],['b','/api/v1/admin/analytics?days=14']]);
  assert.equal(f.$('analyticsStatus').textContent,'analyticsLoading');
  f.requests[2].resolve(analyticsData('beta-14',14));await waitAnalytics();
  assert.match(f.$('analyticsRows').innerHTML,/beta-14/);
  assert.equal(f.$('analyticsSessions').textContent,'14');
});

test('a malformed success is shown as a load failure rather than a zero audience', async () => {
  const f=analyticsFixture(), pending=f.refresh();
  f.requests[0].resolve({});await pending;
  assert.equal(f.$('analyticsStatus').textContent,'analyticsFailed');
  assert.equal(f.$('analyticsSessions').textContent,'—');
  assert.equal(f.$('analyticsRetry').hidden,false);
});

test('analytics discloses distinct summary and UTC day scopes in all supported UI languages',()=>{
  assert.match(html,/data-i18n="analyticsSummaryWindow"/);
  assert.match(html,/data-i18n="analyticsDailyWindow"/);
  const labels=vm.runInNewContext(dashboard.slice(dashboard.indexOf('const dict='),dashboard.indexOf('function loadLocal'))+'\n(dict)',{});
  for(const code of ['en','ru','tg']){
    assert.ok(labels[code].analyticsSummaryWindow.length>30);
    assert.ok(labels[code].analyticsDailyWindow.includes('UTC'));
    assert.notEqual(labels[code].analyticsSummaryWindow,labels[code].analyticsDailyWindow);
  }
});
