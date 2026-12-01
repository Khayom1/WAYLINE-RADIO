import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const script = await readFile(new URL('../docker/icecast/start-icecast.sh', import.meta.url), 'utf8');

test('Icecast entrypoint rejects weak source and admin passwords before configuring the server', () => {
  assert.match(script, /ICECAST_SOURCE_PASSWORD\}" -lt 32/);
  assert.match(script, /ICECAST_ADMIN_PASSWORD\}" -lt 32/);
  for (const [source, admin] of [['short', 'A'.repeat(32)], ['S'.repeat(32), 'short']]) {
    const result = spawnSync('sh', ['-c', script], {
      encoding: 'utf8',
      env: { ...process.env, ICECAST_SOURCE_PASSWORD: source, ICECAST_ADMIN_PASSWORD: admin }
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /at least 32 characters/);
  }
});

test('Icecast entrypoint retains the allowed password character restriction', () => {
  assert.match(script, /\*\[!A-Za-z0-9_-\]\*/);
});
