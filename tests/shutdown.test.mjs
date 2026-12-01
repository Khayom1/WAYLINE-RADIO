import test from 'node:test';
import assert from 'node:assert/strict';
import { closeHttpServer } from '../apps/api/src/shutdown.js';

test('HTTP shutdown waits for normal close and cancels the force-close timer', async () => {
  let forceClosed = 0;
  const server = {
    close(callback) { callback(); },
    closeAllConnections() { forceClosed += 1; }
  };
  await closeHttpServer(server, { graceMs: 20 });
  assert.equal(forceClosed, 0);
});

test('HTTP shutdown force-closes long-lived connections after the grace period', async () => {
  let closeCallback;
  let forceClosed = 0;
  const server = {
    close(callback) { closeCallback = callback; },
    closeAllConnections() { forceClosed += 1; closeCallback(); }
  };
  await closeHttpServer(server, { graceMs: 10 });
  assert.equal(forceClosed, 1);
});
