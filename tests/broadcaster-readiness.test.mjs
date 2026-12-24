import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { canBroadcastTrack } from '../apps/api/src/policy.js';

const worker = readFileSync(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const end = worker.indexOf('\nlet shutdownPromise;');
const start = worker.indexOf('const BROADCAST_READINESS = {');
const previousStart = worker.indexOf('async function tick()');
assert.ok(previousStart >= 0 && end > previousStart);

function fixture({ eligible = track => ({ allowed: track.approved }) } = {}) {
  const readiness = [], held = new Set(), localLaunches = [], changes = [];
  const jobs = new Map(), available = new Set();
  let nextPlaylist = 0;
  let rows = [], unavailable = false, denied = false, lockVerified = true;
  const ctx = {
    busy: false, stopping: false, lockLossPromise: null, lockLossDraining: false, jobs, PLAYLIST_DIR: '/fixture', MEDIA_DIR: '/fixture',
    pool: { async query(){
      if (unavailable) throw new Error('synthetic database unavailable');
      return { rows };
    } },
    randomUUID: () => 'fixture-' + (++nextPlaylist), rm: async () => {},
    resolve: (directory, file) => directory + '/' + file,
    safeMount: slug => Boolean(slug), canBroadcastTrack: eligible,
    resolveManagedAudioFile: async file => available.has(file) ? { file } : null,
    playlistSignature: tracks => JSON.stringify(tracks), shuffleTracks: tracks => tracks,
    ffconcatFile: list => list, mkdir: async () => {},
    async writeFile(path, list){ changes.push(['write', path, Array.from(list)]); },
    async rename(from, to){ changes.push(['rename', from, to]); },
    lockManager: {
      get heldMounts(){ return held; }, lost: false,
      verify: async () => lockVerified, has: slug => held.has(slug),
      async acquire(slug){ if (denied) return false; held.add(slug); return true; },
      async release(slug){ held.delete(slug); },
    },
    startJob(slug, tracks, playlist, signature){
      localLaunches.push(slug);
      changes.push(['start', slug, held.has(slug)]);
      jobs.set(slug, { signature, child: { exitCode: null, signalCode: null } });
    },
    async stopJob(slug, { releaseLock = true } = {}){
      changes.push(['stop', slug, releaseLock]);
      jobs.delete(slug);
      if (releaseLock) held.delete(slug);
    },
    console: {
      info(label, message){ if (label === 'Broadcaster readiness:') readiness.push(message); },
      error(){},
    },
  };
  const tick = vm.runInNewContext(
    worker.slice(start >= 0 ? start : previousStart, end) + '\ntick;', ctx
  );
  return {
    tick, readiness, localLaunches, available, changes, held, jobs,
    setRows(next){ rows = next; },
    denyLock(value){ denied = value; },
    dbUnavailable(value){ unavailable = value; },
    lockVerified(value){ lockVerified = value; },
  };
}

const track = (station_slug, audio_file_path, approved = true) =>
  ({ id: 'synthetic', station_slug, audio_file_path, approved });

test('poll reports distinct known states only when they change; failure recovers without indicating a public mount', async () => {
  const f = fixture();
  f.setRows([track('station-a', '/opaque-a', false)]);
  await f.tick();
  await f.tick();
  assert.equal(f.localLaunches.length, 0);
  f.setRows([track('station-a', '/opaque-a')]);
  await f.tick();
  f.available.add('/opaque-a');
  f.denyLock(true);
  await f.tick();
  assert.equal(f.localLaunches.length, 0);
  f.denyLock(false);
  await f.tick();
  assert.deepEqual(f.localLaunches, ['station-a']);
  f.dbUnavailable(true);
  await f.tick();
  await f.tick();
  f.dbUnavailable(false);
  await f.tick();
  assert.deepEqual(f.readiness, [
    'no tracks passed broadcaster eligibility checks',
    'eligible metadata found, but no managed audio could be resolved',
    'usable audio found, but no owned broadcast child is active',
    'owned broadcast children active; public mount not verified here',
    'poll unavailable; local stream readiness is unknown',
    'owned broadcast children active; public mount not verified here',
  ]);
});

test('mixed ownership has a distinct aggregate message and does not expose fixture identifiers', async () => {
  const f = fixture();
  f.available.add('/opaque-a');
  f.available.add('/opaque-b');
  f.setRows([track('station-a', '/opaque-a')]);
  await f.tick();
  f.denyLock(true);
  f.setRows([track('station-a', '/opaque-a'), track('station-b', '/opaque-b')]);
  await f.tick();
  f.lockVerified(false);
  await f.tick();
  assert.deepEqual(f.readiness, [
    'owned broadcast children active; public mount not verified here',
    'some stations with usable audio have no active owned broadcast child',
    'poll unavailable; local stream readiness is unknown',
  ]);
  assert.ok(f.readiness.every(message => !/opaque|station-[ab]/.test(message)));
});

test('a failed poll at UTC license expiry does not reconcile; the next success updates each affected mount once', async () => {
  let now = new Date('2026-12-23T23:59:59.999Z');
  const f = fixture({ eligible: row => canBroadcastTrack(row, now) });
  const row = (id, slug, path, expiry) => ({
    id, station_slug: slug, audio_file_path: path, license_expires_at: expiry,
    is_active: true, license_verified: true, commercial_allowed: true, streaming_allowed: true,
    license_type: 'Synthetic agreement', license_proof_url: 'https://proof.example.invalid/catalog',
    rights_holder: 'Synthetic owner',
  });
  const expired = 'uploads/11111111-1111-4111-8111-111111111111.mp3';
  const backup = 'uploads/22222222-2222-4222-8222-222222222222.mp3';
  const solo = 'uploads/33333333-3333-4333-8333-333333333333.mp3';
  for (const file of [expired, backup, solo]) f.available.add(file);
  f.setRows([
    row('ending', 'station-a', expired, '2026-12-23'),
    row('backup', 'station-a', backup, '2026-12-25'),
    row('ending-solo', 'station-b', solo, '2026-12-23'),
  ]);
  await f.tick();
  assert.deepEqual(f.changes.filter(([event]) => event === 'write'), [
    ['write', '/fixture/station-a.fixture-1.ffconcat.tmp', [expired, backup]],
    ['write', '/fixture/station-b.fixture-2.ffconcat.tmp', [solo]],
  ]);
  assert.deepEqual([...f.held], ['station-a', 'station-b']);
  f.changes.length = 0;

  now = new Date('2026-12-24T00:00:00.000Z');
  f.dbUnavailable(true);
  await f.tick();
  assert.deepEqual(f.changes, []);
  assert.deepEqual([...f.held], ['station-a', 'station-b']);
  assert.equal(f.readiness.at(-1), 'poll unavailable; local stream readiness is unknown');

  f.dbUnavailable(false);
  await f.tick();
  assert.deepEqual(f.changes, [
    ['stop', 'station-a', false],
    ['write', '/fixture/station-a.fixture-3.ffconcat.tmp', [backup]],
    ['rename', '/fixture/station-a.fixture-3.ffconcat.tmp', '/fixture/station-a.fixture-3.ffconcat'],
    ['start', 'station-a', true],
    ['stop', 'station-b', true],
  ]);
  assert.deepEqual([...f.held], ['station-a']);
  assert.equal(f.jobs.has('station-b'), false);
  f.changes.length = 0;
  await f.tick();
  assert.deepEqual(f.changes, []);
});
