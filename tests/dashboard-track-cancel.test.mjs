import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const dashboard = readFileSync(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const add = dashboard.slice(dashboard.indexOf('async function addTrack(){'), dashboard.indexOf('async function addSource(){'));
const edit = dashboard.slice(dashboard.indexOf('async function editTrack(id){'), dashboard.indexOf('async function editAnnouncement(id){'));
assert.ok(add.length > 0 && edit.length > 0);

const shared = ['Example title', 'Example artist', '', '', '', 'Example agreement', '', '', '', ''];
const addAnswers = [...shared, 'NO', 'NO', 'NO', ''];
const editAnswers = [...shared, '', 'NO', 'NO', 'NO'];

function setup(remote, answers) {
  const original = { id: 'existing', companyId: 'fixture', title: 'Original', artist: 'Original artist',
    composer: '', album: '', category: 'Jazz', licenseType: 'Original agreement', row_version: 1 };
  const state = { tracks: [{ ...original }] }, writes = [], messages = [];
  let prompts = 0, saves = 0, refreshes = 0;
  const instance = vm.runInNewContext(add + '\n' + edit + '\n({addTrack,editTrack})', {
    state, remote, selectedCompany: () => 'fixture', eligible: () => false,
    prompt(){
      assert.ok(prompts < answers.length, 'no additional prompt was expected');
      return answers[prompts++];
    },
    async api(path, method, payload){ writes.push({ path, method, payload }); return {}; },
    async refreshRemote(){ refreshes++; },
    save(){ saves++; }, toast(message){ messages.push(message); },
  });
  return { ...instance, original, state, writes, messages, counts: () => [prompts, saves, refreshes] };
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
