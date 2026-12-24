import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const file = readFileSync(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const dict = file.slice(file.indexOf('const dict='), file.indexOf('const base='));
const renderer = file.slice(file.indexOf('function renderSources(){'), file.indexOf('function renderAnnouncements(){'));
assert.ok(dict.length > 0 && renderer.length > 0);

function fixture(lang, { remote = false, loaded = 'one', availability = 'loading' } = {}) {
  const nodes = new Map();
  const $ = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', innerHTML: '', textContent: '' });
    return nodes.get(id);
  };
  $('reviewStatusFilter').value = 'all';
  const state = { sources: [], items: [] };
  const env = { $, lang, state, remote, loadedRemoteCompanyId: loaded, trackScopeStatus: availability,
    selectedCompany: () => 'one', canEdit: () => false,
    escape: value => String(value ?? '').replaceAll('<', '&lt;'),
  };
  const out = vm.runInNewContext(dict + '\nconst tr = k => dict[lang]?.[k] || dict.en[k] || k;\n' +
    renderer + '\n({renderSources, labels:dict[lang]});', env);
  return { ...out, $, state, result: () => $('informationList').innerHTML, render: out.renderSources };
}

const item = (id, status, companyId = 'one') => ({ id, status, companyId, title: id });

for (const [lang, pending, reject, rejected] of [
  ['en', 'Pending review', 'Reject', 'Rejected'],
  ['ru', 'Ожидает проверки', 'Отклонить', 'Отклонено'],
  ['tg', 'Мунтазири баррасӣ', 'Рад кардан', 'Рад шуд'],
]) {
  test(lang + ' review status, controls and scoped filter remain accurate', () => {
    assert.match(html, /for="reviewStatusFilter"/);
    const f=fixture(lang);
    f.state.items=[item('First review item','pending'),item('Reviewed result','rejected'),item('Other company','pending','two')];
    f.$('reviewStatusFilter').value='pending';
    f.render();
    assert.ok(f.result().includes(pending));
    assert.ok(f.result().includes(reject));
    assert.match(f.result(),/data-action="approve-info"/);
    assert.match(f.result(),/data-action="reject-info"/);
    assert.doesNotMatch(f.result(),/Reviewed result|Other company/);
    f.$('reviewStatusFilter').value='rejected';
    f.render();
    assert.ok(f.result().includes(rejected));
    assert.match(f.result(),/Reviewed result/);
    assert.doesNotMatch(f.result(),/data-action="(?:approve|reject)-info"|Other company/);
    f.$('reviewStatusFilter').value='approved';
    f.render();
    assert.ok(f.result().includes(f.labels.reviewNoMatches));
    assert.equal(f.state.items.length,3);
  });
}

test('review distinguishes unconfigured, newly empty, filtered and unavailable queues', () => {
  const f=fixture('en');
  f.render();
  assert.match(f.result(),/Configure an HTTPS RSS\/Atom source/);
  f.state.sources=[{id:'source',name:'Source',companyId:'one'}];
  f.render();
  assert.match(f.result(),/No items have been collected yet/);
  const loading=fixture('en',{remote:true,loaded:'',availability:'loading'});
  loading.render();
  assert.match(loading.result(),/Loading the review queue/);
  const failed=fixture('en',{remote:true,loaded:'',availability:'unavailable'});
  failed.render();
  assert.match(failed.result(),/Could not load the review queue/);
});
