import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const broadcaster = await readFile(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const smoke = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
const runbook = await readFile(new URL('../docs/BROADCASTING.md', import.meta.url), 'utf8');

test('broadcaster verifies lock-session health before reconciling existing mounts', () => {
  const verify = broadcaster.indexOf('await lockManager.verify()');
  const databaseRead = broadcaster.indexOf('await pool.query(');
  assert.notEqual(verify, -1);
  assert.notEqual(databaseRead, -1);
  assert.ok(verify < databaseRead);
});

test('broadcaster acquires station ownership before writing a playlist or spawning FFmpeg', () => {
  const acquire = broadcaster.indexOf('await lockManager.acquire(slug)');
  const write = broadcaster.indexOf('await writeFile(temporary, ffconcatFile(list)');
  const spawn = broadcaster.indexOf("const child = spawn('ffmpeg', args");
  assert.notEqual(acquire, -1);
  assert.notEqual(write, -1);
  assert.notEqual(spawn, -1);
  assert.ok(acquire < write);
  assert.ok(acquire < spawn);
  assert.match(broadcaster, /Another broadcaster replica owns live mount/);
});

test('lock-session loss stops all local FFmpeg mounts and shutdown releases advisory locks', () => {
  assert.match(broadcaster, /onConnectionLost\(error\)/);
  assert.match(broadcaster, /stopJob\(slug, \{ releaseLock: false \}\)/);
  assert.match(broadcaster, /await lockManager\.close\(\)/);
  assert.match(broadcaster, /await lockManager\.verify\(\)/);
});

test('Docker smoke scales a second broadcaster and verifies it cannot claim the same mount', () => {
  assert.match(smoke, /docker compose up --scale broadcaster=2 -d broadcaster/);
  assert.match(smoke, /Another broadcaster replica owns live mount \/cnu-radio/);
  assert.match(smoke, /docker compose ps -q broadcaster/);
});

test('runbook documents session-affine PostgreSQL requirements for broadcaster replicas', () => {
  assert.match(runbook, /session-level advisory locks/);
  assert.match(runbook, /transaction-pooling/i);
});
