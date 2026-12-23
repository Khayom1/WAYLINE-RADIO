import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const dashboard = source;

test('a newer dashboard toast resets the previous dismissal timer', () => {
  assert.match(source, /let toastTimer=null/);
  assert.match(source, /clearTimeout\(toastTimer\);toastTimer=setTimeout\(\(\)=>el\.classList\.remove\('show'\),2600\)/);
});

test('local demo company creation always produces a non-empty unique fallback slug', () => {
  assert.match(source, /const id='c-'\+Date\.now\(\),slug=name\.trim\(\)[\s\S]*?\|\|'company-'\+id\.slice\(2\)/);
});

function informationReviewFixture(remote, answers, { allowed=true, failure=null, lang='en' }={}) {
  const original={id:'info',companyId:'fixture',status:'pending',row_version:17,original_language:'tg',
    title:'Сарлавҳа',body:'Матн',title_ru:'Прежний заголовок',body_ru:'Прежний текст',title_en:'Previous title',body_en:'Previous text'};
  const state={items:[{...original}],sources:[{id:'source',enabled:true}]};
  const prompts=[],writes=[],saved=[],messages=[];
  let refreshes=0;
  const oneLine=prefix=>source.split('\n').find(line=>line.startsWith(prefix));
  const dictionary=source.slice(source.indexOf('const dict='),source.indexOf('const base='));
  const env={state,remote,lang,KEY:'fixture',canEdit:()=>allowed,
    prompt(label,initial){const i=prompts.length;prompts.push([label,initial]);assert.ok(i<answers.length,'unexpected additional prompt');return answers[i];},
    async api(path,method,payload){writes.push({path,method,payload:JSON.parse(JSON.stringify(payload))});if(failure)throw failure;},
    async refreshRemote(){refreshes++;},storageSet(kind,key,value){saved.push(JSON.parse(value));return true;},render(){},toast(value){messages.push(value);}
  };
  const action=vm.runInNewContext([dictionary,oneLine('const tr='),oneLine('function save('),oneLine('async function action('),'action'].join('\n'),env);
  return {original,state,prompts,writes,saved,messages,refreshes:()=>refreshes,
    apply:(actionName='approve-info',id='info')=>action({dataset:{action:actionName,id}})};
}
const translations=['Новый заголовок','Новый текст','New title','New text'];
for(const remote of [false,true]){
  for(let i=0;i<translations.length;i++){
    test((remote?'connected':'demo')+' information Cancel at prompt '+(i+1),async()=>{
      const answers=[...translations];answers[i]=null;
      const f=informationReviewFixture(remote,answers);
      await f.apply();
      assert.equal(f.prompts.length,i+1);
      assert.deepEqual(f.state.items,[f.original]);
      assert.deepEqual(f.writes,[]);
      assert.deepEqual(f.saved,[]);
      assert.equal(f.refreshes(),0);
      assert.deepEqual(f.messages,[]);
      if(!remote){
        await f.apply('toggle-source','source');
        assert.equal(f.saved.length,1);
        assert.deepEqual(f.saved[0].items,[f.original]);
        assert.equal(f.saved[0].sources[0].enabled,false);
      }
    });
  }
  test((remote?'connected':'demo')+' confirmed blank translation cannot alter a pending row',async()=>{
    const f=informationReviewFixture(remote,['New title',' ','New English title','New English body']);
    await f.apply();
    assert.deepEqual(f.state.items,[f.original]);
    assert.deepEqual(f.writes,[]);
    assert.deepEqual(f.saved,[]);
    assert.equal(f.messages.length,1);
  });
  test((remote?'connected':'demo')+' complete information translations use original text and save once',async()=>{
    const f=informationReviewFixture(remote,translations);
    await f.apply();
    const payload={status:'approved',row_version:17,title_tg:'Сарлавҳа',body_tg:'Матн',title_ru:translations[0],body_ru:translations[1],title_en:translations[2],body_en:translations[3]};
    assert.equal(f.prompts.length,4);
    if(remote){
      assert.deepEqual(f.writes,[{path:'/api/v1/admin/information/info',method:'PATCH',payload}]);
      assert.equal(f.refreshes(),1);
      assert.deepEqual(f.state.items,[f.original]);
    }else{
      assert.equal(f.saved.length,1);
      assert.deepEqual(f.saved[0].items,[{...f.original,...payload}]);
      assert.deepEqual(f.writes,[]);
    }
  });
}
test('information rejection does not prompt; viewer cannot approve',async()=>{
  const f=informationReviewFixture(true,[]);
  await f.apply('reject-info');
  assert.deepEqual(f.writes,[{path:'/api/v1/admin/information/info',method:'PATCH',payload:{status:'rejected',row_version:17}}]);
  const viewer=informationReviewFixture(false,[],{allowed:false});
  await viewer.apply();
  assert.equal(viewer.prompts.length,0);
  assert.deepEqual(viewer.saved,[]);
  assert.deepEqual(viewer.state.items,[viewer.original]);
});
test('connected information conflict refreshes without mutating the row',async()=>{
  const f=informationReviewFixture(true,translations,{failure:Object.assign(new Error('Conflict'),{status:409})});
  await f.apply();
  assert.equal(f.writes.length,1);
  assert.equal(f.refreshes(),1);
  assert.deepEqual(f.state.items,[f.original]);
});

test('local track rights reject impossible expiry dates instead of accepting normalized dates', () => {
  assert.match(source, /function validDateOnly\(value\)/);
  assert.match(source, /date\.getUTCFullYear\(\)===year&&date\.getUTCMonth\(\)===month-1&&date\.getUTCDate\(\)===day/);
  assert.match(source, /if\(expiry&&\(!validDateOnly\(expiry\)\|\|expiry<new Date\(\)\.toISOString\(\)\.slice\(0,10\)\)\)/);
});


test('category filtering includes custom categories stored for the selected company', () => {
  assert.match(source, /function updateCategoryFilter\(\)/);
  assert.match(source, /state\.tracks\.filter\(t=>\(t\.companyId\|\|t\.company_id\)===selectedCompany\(\)\)/);
  assert.match(source, /map\(t=>t\.category\|\|t\.category_name\)/);
  assert.match(source, /updateCategoryFilter\(\);const q=\$\('trackSearch'\)/);
});


test('administrators can schedule, reschedule and cancel public announcements', () => {
  assert.match(source, /async function scheduleAnnouncement\(id\)/);
  assert.match(source, /status:'scheduled',scheduled_at:scheduledAt/);
  assert.match(source, /async function cancelAnnouncement\(id\)/);
  assert.match(source, /status:'cancelled'/);
  assert.match(source, /data-action.*schedule-announcement/);
  assert.match(source, /data-action.*cancel-announcement/);
});

test('announcement scheduling validates a future local date before sending UTC', () => {
  assert.match(source, /Local date and time \(YYYY-MM-DDTHH:mm\)/);
  assert.match(source, /date\.getTime\(\)<=Date\.now\(\)/);
  assert.match(source, /const scheduledAt=date\.toISOString\(\)/);
});


test('station administration can edit name, description and active state', () => {
  assert.match(source, /data-action.*edit-station/);
  assert.match(source, /async function editStation\(id\)/);
  assert.match(source, /if\(a==='edit-station'\)return editStation\(id\)/);
  assert.match(source, /Station description:/);
  assert.match(source, /is_active:isActive/);
});

test('remote feed sources show the collector last-check time and escaped failure details', () => {
  assert.match(dashboard, /lastCheckedAt:s\.last_checked_at,lastError:s\.last_error/);
  assert.match(dashboard, /Last checked/);
  assert.match(dashboard, /Not checked yet/);
  assert.match(dashboard, /escape\(s\.lastError\)/);
  assert.match(dashboard, /Collector error/);
});

test('announcement management shows TTS generation, retry and per-language readiness without exposing raw errors', () => {
  assert.match(dashboard, /a\.audio_files/);
  assert.match(dashboard, /ttsAudioReady/);
  assert.match(dashboard, /ttsAudioPending/);
  assert.match(dashboard, /ttsAudioRetry/);
  assert.match(dashboard, /ttsAudioError/);
  assert.match(dashboard, /languages\.map\(language=>language\.toUpperCase\(\)\)/);
  assert.doesNotMatch(dashboard, /escape\(a\.tts_last_error\)/);
});

test('admin station live state refreshes while overview or station management is visible', () => {
  assert.match(dashboard, /async function refreshStations\(\)/);
  assert.match(dashboard, /state\.stations=\(result\.stations\|\|\[\]\)\.map/);
  assert.match(dashboard, /renderStations\(\);renderOverview\(\)/);
  assert.match(dashboard, /activePage==='overview'\|\|activePage==='stations'/);
  assert.match(dashboard, /stationStatusRequestInFlight/);
});

test('overview reports API/database and Icecast readiness independently', () => {
  assert.match(dashboard, /api\('\/api\/v1\/health'\)/);
  assert.match(dashboard, /health\?\.ok\?tr\('ready'\):tr\('unavailable'\)/);
  assert.match(dashboard, /health\?\.streaming_ready\?tr\('ready'\):tr\('unavailable'\)/);
  assert.match(dashboard, /apiDatabase/);
  assert.match(dashboard, /streamingEngine/);
  assert.match(dashboard, /activePage==='overview'\)refreshHealth\(\)/);
});

test('information queue shows TTS readiness and retry state without rendering raw provider errors', () => {
  assert.match(dashboard, /const files=i\.audio_files/);
  assert.match(dashboard, /i\.tts_retry_at/);
  assert.match(dashboard, /i\.tts_last_error\?tr\('ttsAudioError'\)/);
  assert.match(dashboard, /languages\.length===3\?tr\('ttsAudioReady'\)/);
  assert.doesNotMatch(dashboard, /escape\(i\.tts_last_error\)/);
});

test('feed source health becomes stale after 24 hours and exposes a translated freshness badge', () => {
  assert.match(dashboard, /Date\.now\(\)-checkedAt>24\*60\*60\*1000/);
  assert.match(dashboard, /sourceHealthy/);
  assert.match(dashboard, /sourceStale/);
  assert.match(dashboard, /sourceNeverChecked/);
  assert.match(dashboard, /freshnessTone/);
});


test('admin API preserves HTTP status, refreshes stale edits and loads company audit activity', () => {
  assert.match(dashboard, /error\.status=response\.status/);
  const refreshes = [...dashboard.matchAll(/if\(remote&&error\.status===409\)void refreshRemote\(\);toast\(error\.message\)/g)];
  assert.equal(refreshes.length, 8);
  assert.match(dashboard, /api\/v1\/admin\/audit-logs\?limit=50&offset=0/);
});
