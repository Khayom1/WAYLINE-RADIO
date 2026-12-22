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
  oneLine('function clearTrackFilters('), oneLine('function changeCompany('), oneLine('function renderTracks(')
].join('\n');
assert.ok(dictionary.length > 0 && library.length > 0);

const sample = (id, companyId, category, blocked) =>
  ({ id, companyId, category, artist: 'Artist', title: id, blocked });
function setup(connected = false, language = 'en') {
  const nodes = new Map(), pending = new Map();
  const $ = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', innerHTML: '', classList: { add(){}, remove(){} } });
    return nodes.get(id);
  };
  $('companySelect').value = 'alpha'; $('categoryFilter').value = 'all';
  const companies = [{ id: 'alpha', name: 'Alpha' }, { id: 'beta', name: 'Beta' }];
  const state = { companies, tracks: [] };
  const env = {
    $, state, remote: connected ? { companies } : null, lang: language,
    escape: value => String(value ?? ''), eligible: row => !row.blocked, rights: () => 'reason',
    updateModeLabels(){}, toast(){}, disconnect(){}, renderSources(){}, canManageMembers: () => false,
    api(route) {
      const scope = $('companySelect').value;
      const calls = pending.get(scope) || [];
      const result = new Promise((resolve, reject) => { calls.push({ route, resolve, reject }); });
      pending.set(scope, calls);
      return result;
    },
  };
  const obj = vm.runInNewContext(dictionary + '\n' + oneLine('const tr=') + '\n' +
    oneLine('const selectedCompany=') + '\n' + oneLine('function setOptions(') + '\n' +
    'let remoteRefreshSequence=0,loadedRemoteCompanyId="alpha",analyticsDays=7,trackScopeStatus="loading";\n' +
    library + '\n' + oneLine('async function refreshRemote(') +
    '\nfunction render(){renderTracks()}\n' +
    '({renderTracks,refreshRemote,change:typeof changeCompany==="function"?changeCompany:()=>remote?refreshRemote():render(),' +
    'clear:typeof clearTrackFilters==="function"?clearTrackFilters:()=>{},labels:dict[lang]})', env);
  return {
    ...obj, $, state,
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
