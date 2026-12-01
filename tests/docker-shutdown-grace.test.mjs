import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const compose = await readFile(new URL('../docker-compose.yml', import.meta.url), 'utf8');
const runtimeFiles = await Promise.all([
  readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8'),
  readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8'),
  readFile(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8')
]);

function serviceBlock(name) {
  const match = compose.match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [A-Za-z0-9_-]+:|^volumes:)`, 'm'));
  assert.ok(match, `missing Compose service ${name}`);
  return match[1];
}

test('API and workers have enough time to close database operations on SIGTERM', () => {
  const timeouts = runtimeFiles.map((source) => {
    const match = source.match(/statement_timeout:\\s*(\\d+)/);
    assert.ok(match, 'each database pool must have a bounded statement timeout');
    return Number(match[1]);
  });
  const maximumTimeout = Math.max(...timeouts);
  for (const name of ['api', 'broadcaster', 'collector']) {
    const match = serviceBlock(name).match(/^\\s+stop_grace_period:\\s*(\\d+)s\\s*$/m);
    assert.ok(match, `${name} must declare a stop grace period`);
    assert.ok(Number(match[1]) * 1000 >= maximumTimeout + 5000,
      `${name} must allow the maximum DB statement timeout plus shutdown margin`);
  }
});
