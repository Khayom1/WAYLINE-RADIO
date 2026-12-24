import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const dashboard = readFileSync(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const oneLine = prefix => dashboard.split('\n').find(line => line.startsWith(prefix)) || '';
const labels = dashboard.slice(dashboard.indexOf('const dict='), dashboard.indexOf('const base='));
const dateCheck = oneLine('function validDateOnly(');
const expiryPrompt = dashboard.includes('function askTrackExpiry(')
  ? dashboard.slice(dashboard.indexOf('function askTrackExpiry('), dashboard.indexOf('async function addTrack(){')) : '';
const form = dashboard.includes('let trackFormRevision=0')
  ? dashboard.slice(dashboard.indexOf('let trackFormRevision=0'), dashboard.indexOf('function askTrackExpiry(')) : '';
const add = dashboard.slice(dashboard.indexOf('async function addTrack(){'), dashboard.indexOf('async function addSource(){'));
const edit = dashboard.slice(dashboard.indexOf('async function editTrack(id){'), dashboard.indexOf('async function editAnnouncement(id){'));
assert.ok(add.length > 0 && edit.length > 0);

const shared = ['Example title', 'Example artist', '', '', '', 'Example agreement', '', '', '', ''];
const addAnswers = [...shared, 'NO', 'NO', 'NO', ''];
const editAnswers = [...shared, '', 'NO', 'NO', 'NO'];

function setup(remote, answers, lang = "en", failure = null) {
  const original = { id: 'existing', companyId: 'fixture', title: 'Original', artist: 'Original artist',
    composer: '', album: '', category: 'Jazz', licenseType: 'Original agreement', row_version: 1 };
  const state = { tracks: [{ ...original }] }, writes = [], messages = [], promptsSeen = [];
  let prompts = 0, saves = 0, refreshes = 0, company = 'fixture';
  const instance = vm.runInNewContext([labels, oneLine('const tr='), dateCheck, expiryPrompt, form, add, edit, '({addTrack,editTrack})'].join('\n'), {
    state, remote, lang, selectedCompany: () => company, eligible: () => false,
    prompt(label, initial){
      promptsSeen.push({ label, initial });
      assert.ok(prompts < answers.length, 'no additional prompt was expected');
      return answers[prompts++];
    },
    async api(path, method, payload){ writes.push({ path, method, payload }); if (failure) throw failure; return {}; },
    async refreshRemote(){ refreshes++; },
    save(){ saves++; }, toast(message){ messages.push(message); },
  });
  return { ...instance, original, state, writes, messages, promptsSeen, setCompany: value => { company=value; }, counts: () => [prompts, saves, refreshes] };
}

for (const remote of [false, true]) {
  for (const [action, answers] of [['add', addAnswers], ['edit', editAnswers]]) {
    for (let index = 0; index < answers.length; index++) {
      test((remote ? 'connected' : 'demo') + ' ' + action + ' Cancel at prompt ' + (index + 1), async () => {
        const response = answers.slice();
        response[index] = null;
        const fixture = setup(remote, response);
        if (action === 'add') await fixture.addTrack(); else await fixture.editTrack('existing');
        assert.deepEqual(fixture.counts(), [index + 1, 0, 0]);
        assert.deepEqual(fixture.writes, []);
        assert.deepEqual(fixture.state.tracks, [fixture.original]);
        assert.deepEqual(fixture.messages, []);
      });
    }
  }
}

test('demo Add stores one record with optional fields blank and permission explicitly not granted', async () => {
  const fixture = setup(false, addAnswers);
  await fixture.addTrack();
  assert.deepEqual(fixture.counts(), [14, 1, 0]);
  assert.equal(fixture.state.tracks.length, 2);
  assert.equal(fixture.state.tracks[0].category, 'Uncategorized');
  assert.equal(fixture.state.tracks[0].expires, '');
  assert.equal(fixture.state.tracks[0].commercialAllowed, false);
  assert.equal(fixture.state.tracks[0].streamingAllowed, false);
  assert.equal(fixture.state.tracks[0].licenseVerified, false);
});

test('connected Add sends a single draft metadata request and preserves blank expiry and explicit No', async () => {
  const fixture = setup(true, addAnswers);
  await fixture.addTrack();
  assert.deepEqual(fixture.counts(), [14, 0, 1]);
  assert.equal(fixture.writes.length, 1);
  assert.equal(fixture.writes[0].method, 'POST');
  assert.equal(fixture.writes[0].payload.license_expires_at, null);
  assert.equal(fixture.writes[0].payload.commercial_allowed, false);
  assert.equal(fixture.writes[0].payload.streaming_allowed, false);
  assert.equal(fixture.writes[0].payload.license_verified, false);
});

test('connected Edit still saves a completed sequence once', async () => {
  const validCategory = editAnswers.slice();
  validCategory[4] = 'Jazz';
  const ready = setup(true, validCategory);
  await ready.editTrack('existing');
  assert.deepEqual(ready.counts(), [14, 0, 1]);
  assert.equal(ready.writes.length, 1);
  assert.equal(ready.writes[0].method, 'PATCH');
  assert.equal(ready.writes[0].payload.license_expires_at, null);
});

for (const [language, guidance] of [
  ['en', 'Saving rights details does not grant permission to broadcast.'],
  ['ru', 'Сохранение сведений о правах не даёт разрешения на вещание.'],
  ['tg', 'Сабти маълумоти ҳуқуқӣ иҷозати пахш намедиҳад.'],
]) {
  test(language + ' guidance appears before entering broadcast rights (Add and Edit)', async () => {
    const f = setup(true, [null,null], language);
    await f.addTrack();
    await f.editTrack('existing');
    assert.ok(f.promptsSeen.every(prompt => prompt.label.includes(guidance)));
    assert.deepEqual(f.writes, []);
  });
}

for (const [action, answers, expiryIndex] of [['add', addAnswers, 13], ['edit', editAnswers, 10]]) {
  test(action + ' replaces only the invalid date and retains other entered metadata', async () => {
    const attempt = answers.slice();
    attempt.splice(expiryIndex, 1, '2026-02-30', '2028-02-29');
    const f = setup(true, attempt);
    if (action === 'add') await f.addTrack(); else await f.editTrack('existing');
    assert.equal(f.promptsSeen[expiryIndex+1].initial, '2026-02-30');
    assert.match(f.promptsSeen[expiryIndex+1].label, /valid date/i);
    assert.deepEqual(f.counts(),[15,0,1]);
    assert.equal(f.writes[0].payload.license_expires_at,'2028-02-29');
    assert.equal(f.writes[0].payload.title, 'Example title');
    assert.equal(f.writes[0].payload.license_verified, false);
  });
}

test('cancel while correcting an invalid expiry does not write or claim rights were saved', async () => {
  const f = setup(true, [...addAnswers.slice(0,13), '2026-02-30', null]);
  await f.addTrack();
  assert.deepEqual(f.counts(),[15,0,0]);
  assert.deepEqual(f.writes,[]);
  assert.deepEqual(f.messages,[]);
});

test('a rejected rights write does not change saved fields or trigger automatic retry', async () => {
  const fail = Object.assign(new Error('Synthetic rights write rejected'), {status:422});
  const f = setup(true, editAnswers, 'en', fail);
  await f.editTrack('existing');
  assert.equal(f.writes.length,1);
  assert.deepEqual(f.state.tracks,[f.original]);
  assert.deepEqual(f.messages,['Synthetic rights write rejected']);
});

for (const [action, base] of [['add', addAnswers], ['edit', editAnswers]]) {
  test(action + ' reopens a validation-rejected draft without reusing VERIFY or resubmitting', async () => {
    const first=[...base]; first[0]='Unstored title';
    first[action==='add' ? 12 : 13]='VERIFY';
    const fail=Object.assign(new Error('Review the values'),{status:422});
    const f=setup(true,[...first,...first.slice(0,-1),null,null],'en',fail);
    const open=()=>action==='add' ? f.addTrack() : f.editTrack('existing');
    await open(); await open();
    assert.equal(f.promptsSeen[14].initial,'Unstored title');
    assert.equal(f.promptsSeen[14+(action==='add' ? 12 : 13)].initial,'');
    assert.deepEqual(f.state.tracks,[f.original]);
    assert.equal(f.writes.length,1);
    await open(); // Cancel consumed the rejected values.
    assert.notEqual(f.promptsSeen.at(-1).initial,'Unstored title');
    assert.equal(f.writes.length,1);
  });
}

test('an uncertain failure or stale row conflict does not stage rejected rights for replay', async () => {
  for (const status of [409,503,undefined]) {
    const f=setup(true,[...editAnswers,null],'en',Object.assign(new Error('fixture'),{status}));
    await f.editTrack('existing'); await f.editTrack('existing');
    assert.equal(f.promptsSeen[14].initial,'Original');
    assert.equal(f.writes.length,1);
  }
});

test('validation retry defaults cannot cross a company or row-version change', async () => {
  for (const separated of ['company','version']) {
    const f=setup(true,[...editAnswers,null],'en',Object.assign(new Error('fixture'),{status:400}));
    await f.editTrack('existing');
    if (separated==='company') f.setCompany('other-company');
    else f.state.tracks[0].row_version=2;
    await f.editTrack('existing');
    assert.equal(f.promptsSeen[14].initial,'Original');
    assert.equal(f.writes.length,1);
  }
});
