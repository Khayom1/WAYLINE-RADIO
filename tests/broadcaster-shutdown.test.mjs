import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForIdle } from '../apps/worker/src/shutdown-policy.js';

test('broadcaster shutdown waits until the active polling cycle finishes', async () => {
  let busy = true;
  const waits = [];
  await waitForIdle(() => busy, async milliseconds => {
    waits.push(milliseconds);
    if (waits.length === 3) busy = false;
  });
  assert.deepEqual(waits, [20, 20, 20]);
});

test('broadcaster shutdown does not delay when no polling cycle is active', async () => {
  let sleeps = 0;
  await waitForIdle(() => false, async () => { sleeps += 1; });
  assert.equal(sleeps, 0);
});
