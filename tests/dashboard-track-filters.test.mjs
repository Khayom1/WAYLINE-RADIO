import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const markup = readFileSync(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const oneLine = prefix => source.split('\n').find(line => line.startsWith(prefix)) || '';
const dictionary = source.slice(source.indexOf('const dict='), source.indexOf('const base='));
const library = [
  oneLine('function updateCategoryFilter('), oneLine('function resetTrackFilters('),
  oneLine('let trackFormRevision='), oneLine('function clearTrackFormDraft('),
  oneLine('function clearTrackFilters('), oneLine('function changeCompany('), oneLine('function renderTracks(')
].join('\n');
assert.ok(dictionary.length > 0 && library.length > 0);

const sample = (id, companyId, category, blocked) =>
  ({ id, companyId, category, artist: 'Artist', title: id, blocked });
function setup(connected = false, language = 'en', role = 'editor') {
  const nodes = new Map(), pending = new Map(), messages = [];
  let pickerOpens = 0;
  const $ = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', innerHTML: '', dataset: {}, hidden: true, click(){ pickerOpens++; }, classList: { add(){}, remove(){} } });
    return nodes.get(id);
  };
  $('companySelect').value = 'alpha'; $('categoryFilter').value = 'all';
  const companies = [{ id: 'alpha', name: 'Alpha', role }, { id: 'beta', name: 'Beta', role }];
  const state = { companies, tracks: [] };
  const env = {
    $, state, remote: connected ? { companies } : null, lang: language,
    escape: value => String(value ?? ''), eligible: row => !row.blocked, rights: () => 'reason',
    updateModeLabels(){}, toast(message){ messages.push(message); }, disconnect(){}, renderSources(){}, canManageMembers: () => false,
    api(route, method = 'GET') {
      if (method !== 'GET') {
        const calls = pending.get($('companySelect').value) || [];
        calls.push({route,method}); pending.set($('companySelect').value,calls);
        return Promise.reject(new Error('Unexpected synthetic mutation'));
      }
      const scope = $('companySelect').value;
      const calls = pending.get(scope) || [];
      const result = new Promise((resolve, reject) => { calls.push({ route, resolve, reject }); });
      pending.set(scope, calls);
      return result;
    },
  };
  const obj = vm.runInNewContext(dictionary + '\n' + oneLine('const tr=') + '\n' +
    oneLine('const selectedCompany=') + '\n' + oneLine('function currentRole(') + '\n' + oneLine('function canEdit(') + '\n' + oneLine('function setOptions(') + '\n' +
    'let remoteRefreshSequence=0,loadedRemoteCompanyId="alpha",activePage="library",trackScopeStatus="loading";\n' +
    library + '\n' + oneLine('async function refreshRemote(') + '\n' + oneLine('async function action(') +
    '\nfunction render(){renderTracks()}\n' +
    '({renderTracks,refreshRemote,action,change:typeof changeCompany==="function"?changeCompany:()=>remote?refreshRemote():render(),' +
    'clear:typeof clearTrackFilters==="function"?clearTrackFilters:()=>{},labels:dict[lang]})', env);
  return {
    ...obj, $, state, messages, requestsFor: scope => (pending.get(scope)||[]).length, pickerCount: () => pickerOpens,
    reply(scope, rows) {
      const requests = pending.get(scope); pending.delete(scope);
      for (const item of requests) {
        item.resolve(item.route.endsWith('/tracks') ? { tracks: rows } : {});
      }
    },
    reject(scope) {
      const requests = pending.get(scope); pending.delete(scope);
      for (const item of requests) item.reject(new Error('fixture unavailable'));
    },
  };
}

test('empty company excludes other-company rows and has true-empty guidance', () => {
  const f = setup();
  f.state.tracks = [sample('Other-company row', 'beta', 'Jazz', true)];
  f.renderTracks();
  assert.match(f.$('trackRows').innerHTML, /This company has no tracks yet/);
  assert.doesNotMatch(f.$('blockedRows').innerHTML, /Other-company row/);
});

test('filters that hide blocked tracks say so, and resetting restores those rows with rights unchanged', () => {
  const f = setup();
  const blocked = sample('Blocked sample', 'alpha', 'Rock', true);
  f.state.tracks = [blocked, sample('Usable sample', 'alpha', 'Jazz', false), sample('Other row', 'beta', 'Rock', true)];
  f.$('categoryFilter').value = 'Jazz';
  f.renderTracks();
  assert.match(f.$('blockedRows').innerHTML, /No blocked tracks match these filters/);
  f.$('trackSearch').value = 'no matches';
  f.renderTracks();
  assert.match(f.$('trackRows').innerHTML, /No tracks match. Clear the filters/);
  assert.match(markup, /type="button" id="clearTrackFilters"/);
  f.clear();
  assert.match(f.$('blockedRows').innerHTML, /Blocked sample/);
  assert.doesNotMatch(f.$('blockedRows').innerHTML, /Other row/);
  assert.equal(blocked.blocked, true);
});

test('changing a connected company clears prior filters, preserves same-company filters, and ignores late rows', async () => {
  const f = setup(true);
  f.$('trackSearch').value = 'alpha'; f.$('categoryFilter').value = 'Rock';
  const prior = f.refreshRemote();
  f.$('companySelect').value = 'beta';
  const current = f.change();
  assert.match(f.$('trackRows').innerHTML, /Loading tracks for this company/);
  f.reply('beta', [{ id: 'b', title: 'Visible beta sample', artist: 'Artist', category_name: 'Jazz' }]);
  await current;
  f.reply('alpha', [{ id: 'a', title: 'Late alpha sample', artist: 'Artist', category_name: 'Rock' }]);
  await prior;
  assert.equal(f.$('trackSearch').value, '');
  assert.equal(f.$('categoryFilter').value, 'all');
  assert.match(f.$('trackRows').innerHTML, /Visible beta sample/);
  assert.doesNotMatch(f.$('trackRows').innerHTML, /Late alpha sample/);
  f.$('trackSearch').value = 'beta'; f.$('categoryFilter').value = 'Jazz';
  const same = f.refreshRemote();
  f.reply('beta', [{ id: 'b', title: 'Updated beta sample', artist: 'Artist', category_name: 'Jazz' }]);
  await same;
  assert.equal(f.$('trackSearch').value, 'beta');
  assert.equal(f.$('categoryFilter').value, 'Jazz');
});

test('could-not-load feedback is different from empty', async () => {
  const f = setup(true);
  f.$('companySelect').value = 'beta';
  const request = f.change();
  f.reject('beta');
  await request;
  assert.match(f.$('trackRows').innerHTML, /Could not load tracks for this company/);
  assert.doesNotMatch(f.$('blockedRows').innerHTML, /No blocked tracks/);
});

test('filter reset and empty-state language coverage is complete in Russian and Tajik', () => {
  for (const lang of ['ru', 'tg']) {
    const f = setup(false, lang);
    const english = setup(false, 'en').labels;
    for (const key of ['clearTrackFilters','tracksEmpty','tracksNoMatches','tracksLoading','tracksUnavailable','blockedHidden','blockedNone']) {
      assert.equal(typeof f.labels[key], 'string');
      assert.notEqual(f.labels[key], english[key]);
    }
    f.renderTracks();
    assert.ok(f.$('trackRows').innerHTML.includes(f.labels.tracksEmpty));
  }
});

for (const [language, reason] of [
  ['en', 'Audio uploads are unavailable in demo mode. Connect the API to upload files.'],
  ['ru', 'В деморежиме загрузка аудио недоступна. Подключите API, чтобы загружать файлы.'],
  ['tg', 'Дар реҷаи намоишӣ боргузории аудио дастрас нест. Барои боргузорӣ API-ро пайваст кунед.'],
]) {
  test('demo disables upload and explains how to enable it (' + language + ')', async () => {
    const f = setup(false, language);
    f.state.tracks = [sample('Demo track', 'alpha', 'Jazz', true)];
    f.renderTracks();
    assert.match(markup, /id="trackUploadHint"/);
    assert.equal(f.$('trackUploadHint').textContent, reason);
    assert.equal(f.$('trackUploadHint').hidden, false);
    assert.match(f.$('trackRows').innerHTML, /<button[^>]*disabled[^>]*aria-describedby="trackUploadHint"/);
    assert.match(f.$('trackRows').innerHTML, /data-action="edit-track"/);
    await f.action({ dataset: { action: 'upload-track-audio', id: 'Demo track' } });
    assert.equal(f.pickerCount(), 0);
    assert.deepEqual(f.messages, [reason]);
  });
}

test('connected upload opens the existing picker without performing an upload', async () => {
  const f = setup(true);
  f.state.tracks = [sample('Connected track', 'alpha', 'Jazz', true)];
  f.$('trackAudioFile').value = 'previous-file';
  f.renderTracks();
  assert.equal(f.$('trackUploadHint').hidden, true);
  assert.doesNotMatch(f.$('trackRows').innerHTML, /<button[^>]*disabled/);
  await f.action({ dataset: { action: 'upload-track-audio', id: 'Connected track' } });
  assert.equal(f.$('trackAudioFile').dataset.trackId, 'Connected track');
  assert.equal(f.$('trackAudioFile').value, '');
  assert.equal(f.pickerCount(), 1);
  assert.deepEqual(f.messages, []);
});

test('existing viewer action guard still blocks the connected picker', async () => {
  const f = setup(true, 'en', 'viewer');
  await f.action({ dataset: { action: 'upload-track-audio', id: 'Viewer fixture' } });
  assert.equal(f.pickerCount(), 0);
  assert.deepEqual(f.messages, ['This company account is read-only.']);
});

function renderWithRoles(language, connected = true) {
  const nodes = new Map();
  const $ = id => {
    if (!nodes.has(id)) nodes.set(id, {value:'',textContent:'',hidden:true,classList:{remove(){}}});
    return nodes.get(id);
  };
  const buttons = ['add-track','edit-track','upload-track-audio','export-analytics','add-company'].map(action=>({
    dataset:{action},disabled:false,hidden:false,title:'',
    removeAttribute(name){ if(name==='title')this.title=''; },
  }));
  const companies=[{id:'alpha',role:'viewer'},{id:'beta',role:'editor'}];
  const env = {
    $,lang:language,remote:connected?{companies}:null,state:{companies},activePage:'library',
    document:{documentElement:{},querySelectorAll(selector){return selector==='[data-action]'?buttons:[];}},
    canManageMembers:()=>false, setOptions(){}, renderOverview(){},renderCompanies(){},
    renderStations(){},renderTracks(){},renderSources(){},renderAnnouncements(){},
    renderTeam(){},renderActivity(){},renderAnalytics(){},updateModeLabels(){},
  };
  const render=vm.runInNewContext([dictionary, oneLine('const tr='),oneLine('const selectedCompany='),
    oneLine('function currentRole('),oneLine('function canEdit('),oneLine('function canCreateCompany('),
    oneLine('function render('),'render'].join('\n'),env);
  return { $,buttons, run(company){$('companySelect').value=company;render();} };
}

for (const [language, notice, reason] of [
  ['en','This company account is read-only. You can view data but cannot make changes.','This company account is read-only.'],
  ['ru','Доступ к этой компании только для чтения. Можно просматривать данные, но нельзя их менять.','Доступ к этой компании только для чтения.'],
  ['tg','Дастрасӣ ба ин ширкат танҳо барои хондан аст. Маълумотро дидан мумкин аст, аммо тағйир додан не.','Дастрасӣ ба ин ширкат танҳо барои хондан аст.'],
]) {
  test('the dashboard explains viewer-only access and keeps export available in '+language, async () => {
    const f=renderWithRoles(language);
    f.run('alpha');
    assert.equal(f.$('companyReadOnlyNotice').hidden,false);
    assert.equal(f.$('companyReadOnlyNotice').textContent,notice);
    assert.deepEqual(f.buttons.slice(0,4).map(b=>b.disabled),[true,true,true,false]);
    assert.equal(f.buttons[0].title,reason);
    assert.equal(f.buttons[4].hidden,true);
    const dispatch=setup(true,language,'viewer');
    for(const action of ['add-track','edit-track','upload-track-audio','delete-track','approve-announcement']) {
      await dispatch.action({dataset:{action,id:'synthetic'}});
    }
    assert.equal(dispatch.pickerCount(),0);
    assert.deepEqual(dispatch.messages,Array(5).fill(reason));
    f.run('beta');
    assert.equal(f.$('companyReadOnlyNotice').hidden,true);
    assert.deepEqual(f.buttons.slice(0,4).map(b=>b.disabled),[false,false,false,false]);
    assert.equal(f.buttons[0].title,'');
    assert.match(markup, /id="companyReadOnlyNotice"[^>]*hidden/);
  });
}

test('the full demo render does not re-enable audio upload disabled by the track renderer', () => {
  const f=renderWithRoles('en',false);
  f.run('alpha');
  assert.equal(f.$('companyReadOnlyNotice').hidden,true);
  assert.deepEqual(f.buttons.slice(0,4).map(b=>b.disabled),[false,false,true,false]);
});

for (const [language, reason] of [
  ['en','Complete the title and text in Tajik, Russian, and English before approving.'],
  ['ru','Перед утверждением заполните заголовок и текст на таджикском, русском и английском языках.'],
  ['tg','Пеш аз тасдиқ сарлавҳа ва матнро ба тоҷикӣ, русӣ ва англисӣ пур кунед.'],
]) {
  test('incomplete announcement approval keeps the draft intact in '+language, async () => {
    for(const connected of [false,true]) {
      const f=setup(connected,language);
      const item={id:'synthetic',status:'draft',row_version:'fixture-version',title_tg:'  Салом ',body_tg:'Паём',
        title_ru:'Заголовок',body_ru:' ',title_en:'Title',body_en:'Message'};
      f.state.announcements=[item];
      const before=JSON.stringify(item);
      await f.action({dataset:{action:'approve-announcement',id:item.id}});
      assert.deepEqual(f.messages,[reason]);
      assert.equal(f.requestsFor('alpha'),0);
      assert.equal(JSON.stringify(item),before);
    }
  });
}
