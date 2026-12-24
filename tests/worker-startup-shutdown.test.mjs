import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = [
  '../apps/worker/src/broadcaster.js',
  '../apps/worker/src/collector.js'
];

for (const file of files) {
  test(file + ' installs shutdown handlers before its initial asynchronous poll', async () => {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    const firstPoll = source.indexOf('await tick();');
    assert.notEqual(firstPoll, -1, 'initial poll must be explicit');
    for (const signal of ['SIGTERM', 'SIGINT']) {
      const registration = source.indexOf("process.on('" + signal + "'");
      assert.notEqual(registration, -1, signal + ' handler must be installed');
      assert.ok(registration < firstPoll, signal + ' handler must precede the initial poll');
    }
  });
}

test('broadcaster does not restart its poll timer when shutdown begins during the initial poll', async () => {
  const source = await readFile(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
  assert.match(source, /await tick\(\);\s*if \(!stopping\) \{\s*timer = setInterval\(tick, POLL_MS\)/);
  assert.match(source, /shutdownHeartbeatPromise=Promise\.resolve\(\)\.then\(\(\) => heartbeat\.stop\(\)\)/);
  assert.match(source, /await stopShutdownHeartbeat\(\);\s*await pool\.end\(\)/);
});
