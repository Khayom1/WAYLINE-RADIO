import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const paths = [
  '../apps/api/src/server.js',
  '../apps/worker/src/collector.js',
  '../apps/worker/src/broadcaster.js'
];

test('long-running PostgreSQL pools bound connection and statement waits', async () => {
  for (const path of paths) {
    const source = await readFile(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /connectionTimeoutMillis:\s*5000/, path);
    assert.match(source, /idleTimeoutMillis:\s*30000/, path);
    assert.match(source, /statement_timeout:\s*30000/, path);
  }
});

test('long-running PostgreSQL pools handle idle client errors without an unhandled EventEmitter error', async () => {
  for (const path of paths) {
    const source = await readFile(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /pool\.on\('error',\s*error\s*=>\s*console\.error\(/, path);
  }
});
