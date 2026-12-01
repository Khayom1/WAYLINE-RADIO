import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveMountCache } from '../apps/api/src/live-mount-cache.js';

test('live mount snapshots are cached for the configured TTL and copied for callers', async () => {
  let now = 0;
  let calls = 0;
  const getMounts = createLiveMountCache(async () => {
    calls += 1;
    return new Set(['cnu-radio']);
  }, { ttlMs: 100, now: () => now });

  const first = await getMounts();
  first.add('injected-mount');
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.equal(calls, 1);

  now = 101;
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.equal(calls, 2);
});

test('concurrent live mount refreshes share one Icecast request', async () => {
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const getMounts = createLiveMountCache(async () => {
    calls += 1;
    await gate;
    return new Set(['etl-radio']);
  });

  const first = getMounts();
  const second = getMounts();
  await Promise.resolve();
  assert.equal(calls, 1);
  release();
  assert.deepEqual([...await first], ['etl-radio']);
  assert.deepEqual([...await second], ['etl-radio']);
});

test('a failed refresh keeps the last successful mount snapshot and retries later', async () => {
  let now = 0;
  let fail = false;
  let calls = 0;
  const getMounts = createLiveMountCache(async () => {
    calls += 1;
    if (fail) throw new Error('Icecast unavailable');
    return new Set(['cnu-radio']);
  }, { ttlMs: 50, now: () => now });

  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  now = 51;
  fail = true;
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.equal(calls, 2);

  now = 102;
  fail = false;
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.equal(calls, 3);
});

test('failed refreshes are backed off and stale live status expires', async () => {
  let now = 0;
  let fail = false;
  let calls = 0;
  const getMounts = createLiveMountCache(async () => {
    calls += 1;
    if (fail) throw new Error('Icecast unavailable');
    return ['cnu-radio'];
  }, { ttlMs: 100, staleTtlMs: 200, now: () => now });

  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  now = 101;
  fail = true;
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.equal(calls, 2, 'requests during retry backoff must not hammer Icecast');

  now = 202;
  assert.deepEqual([...await getMounts()], ['cnu-radio']);
  assert.equal(calls, 3);
  now = 303;
  assert.deepEqual([...await getMounts()], []);
  assert.equal(calls, 4);
});
