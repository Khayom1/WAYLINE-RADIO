import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('CI smoke script expands required environment variables in Bash', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  for (const name of ['POSTGRES_PASSWORD', 'JWT_SECRET', 'ICECAST_SOURCE_PASSWORD', 'ICECAST_ADMIN_PASSWORD']) {
    assert.ok(script.includes('$' + '{' + name + '}'), name + ' must be expanded by Bash');
    assert.ok(!script.includes('\\' + '$' + '{' + name), name + ' must not be escaped');
  }
});

test('Docker smoke test verifies API readiness during an Icecast outage and recovery', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /docker compose stop icecast/);
  assert.match(script, /streaming_ready!==false/);
  assert.match(script, /docker compose start icecast/);
  assert.match(script, /Streaming readiness recovered after Icecast restart/);
});
