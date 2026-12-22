import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const worker = readFileSync(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const end = worker.indexOf('\nlet shutdownPromise;');
const start = worker.indexOf('const BROADCAST_READINESS = {');
const previousStart = worker.indexOf('async function tick()');
assert.ok(previousStart >= 0 && end > previousStart);

function fixture() {
  const readiness = [], held = new Set(), localLaunches = [];
  const jobs = new Map(), available = new Set();
  let rows = [], unavailable = false, denied = false, lockVerified = true;
  const ctx = {
    busy: false, stopping: false, lockLossPromise: null, jobs, PLAYLIST_DIR: '/fixture', MEDIA_DIR: '/fixture',
    pool: { async query(){
      if (unavailable) throw new Error('synthetic database unavailable');
      return { rows };
    } },
    resolve: (directory, file) => directory + '/' + file,
    safeMount: slug => Boolean(slug), canBroadcastTrack: track => ({ allowed: track.approved }),
    resolveManagedAudioFile: async file => available.has(file) ? { file } : null,
    playlistSignature: tracks => JSON.stringify(tracks), shuffleTracks: tracks => tracks,
    ffconcatFile: list => list, mkdir: async () => {}, writeFile: async () => {}, rename: async () => {},
    lockManager: {
      get heldMounts(){ return held; }, lost: false,
      verify: async () => lockVerified, has: slug => held.has(slug),
      async acquire(slug){ if (denied) return false; held.add(slug); return true; },
      async release(slug){ held.delete(slug); },
    },
    startJob(slug, tracks, playlist, signature){
      localLaunches.push(slug);
      jobs.set(slug, { signature, child: { exitCode: null, signalCode: null } });
    },
    async stopJob(slug, { releaseLock = true } = {}){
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
    tick, readiness, localLaunches, available,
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
