import test from 'node:test';
import assert from 'node:assert/strict';
import { mapWithConcurrency } from '../apps/worker/src/bounded-concurrency.js';

test('bounded worker pool respects its limit and preserves input result order', async () => {
  let active = 0;
  let maximum = 0;
  const results = await mapWithConcurrency([1, 2, 3, 4, 5, 6], 3, async value => {
    active += 1;
    maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 2));
    active -= 1;
    return value * 10;
  });
  assert.equal(maximum, 3);
  assert.deepEqual(results, [10, 20, 30, 40, 50, 60]);
});

test('bounded worker pool handles empty and single-item queues without extra workers', async () => {
  let calls = 0;
  assert.deepEqual(await mapWithConcurrency([], 3, async value => value), []);
  assert.deepEqual(await mapWithConcurrency([7], 3, async value => { calls += 1; return value; }), [7]);
  assert.equal(calls, 1);
});

test('bounded worker pool stops scheduling new work after a task fails', async () => {
  const started = [];
  await assert.rejects(mapWithConcurrency([1, 2, 3, 4, 5], 2, async value => {
    started.push(value);
    if (value === 1) throw new Error('provider unavailable');
    await new Promise(resolve => setTimeout(resolve, 5));
    return value;
  }), /provider unavailable/);
  assert.deepEqual(started.sort(), [1, 2]);
});

test('bounded worker pool validates queue, concurrency and mapper inputs', async () => {
  await assert.rejects(mapWithConcurrency(null, 2, async value => value), /task array/);
  await assert.rejects(mapWithConcurrency([], 0, async value => value), /Concurrency/);
  await assert.rejects(mapWithConcurrency([], 9, async value => value), /Concurrency/);
  await assert.rejects(mapWithConcurrency([], 1, null), /mapper/);
});
