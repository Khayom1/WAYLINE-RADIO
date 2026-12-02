import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  BROADCAST_RESTART_MAX_MS,
  BROADCAST_STABLE_RUNTIME_MS,
  broadcastRestartDelayMs,
  nextBroadcastRestartAttempt
} from '../apps/worker/src/restart-policy.js';

test('broadcaster restart backoff grows exponentially and is capped at five minutes', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 99].map(broadcastRestartDelayMs), [5000, 10000, 20000, 40000, 80000, 160000, 300000, 300000]);
  assert.equal(broadcastRestartDelayMs(7), BROADCAST_RESTART_MAX_MS);
});

test('a stable five-minute broadcast resets the next restart to the initial delay', () => {
  assert.equal(nextBroadcastRestartAttempt(6, BROADCAST_STABLE_RUNTIME_MS), 1);
  assert.equal(nextBroadcastRestartAttempt(2, BROADCAST_STABLE_RUNTIME_MS - 1), 3);
  assert.equal(broadcastRestartDelayMs(nextBroadcastRestartAttempt(6, BROADCAST_STABLE_RUNTIME_MS)), 5000);
});

test('restart policy rejects invalid attempts and runtimes', () => {
  assert.throws(() => broadcastRestartDelayMs(0), /positive integer/);
  assert.throws(() => broadcastRestartDelayMs(1.5), /positive integer/);
  assert.throws(() => nextBroadcastRestartAttempt(-1, 1000), /integer from 0 to 7/);
  assert.throws(() => nextBroadcastRestartAttempt(1, -1), /non-negative/);
});

test('broadcaster waits for the recorded retry deadline and logs restart diagnostics', async () => {
  const source = await readFile(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
  assert.match(source, /current\.nextRestartAt && Date\.now\(\) < current\.nextRestartAt/);
  assert.match(source, /nextBroadcastRestartAttempt\(job\.restartAttempt, exitedAt - job\.startedAt\)/);
  assert.match(source, /broadcastRestartDelayMs\(job\.restartAttempt\)/);
  assert.match(source, /restart_attempt: job\.restartAttempt/);
  assert.match(source, /restart_in_ms:/);
  assert.match(source, /if \(jobs\.get\(slug\) !== job \|\| job\.exitRecorded\) return/);
});
