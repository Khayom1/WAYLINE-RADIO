import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const broadcaster = await readFile(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const smoke = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
const runbook = await readFile(new URL('../docs/BROADCASTING.md', import.meta.url), 'utf8');
const compose = await readFile(new URL('../docker-compose.yml', import.meta.url), 'utf8');
const envExample = await readFile(new URL('../.env.example', import.meta.url), 'utf8');

test('broadcaster verifies lock-session health before reconciling existing mounts', () => {
  const verify = broadcaster.indexOf('await lockManager.verify()');
  const databaseRead = broadcaster.indexOf('await pool.query(');
  assert.notEqual(verify, -1);
  assert.notEqual(databaseRead, -1);
  assert.ok(verify < databaseRead);
});

test('broadcaster acquires station ownership before writing a playlist or starting FFmpeg', () => {
  const acquire = broadcaster.indexOf('await lockManager.acquire(slug)');
  const write = broadcaster.indexOf('await writeFile(temporary, ffconcatFile(list)');
  const start = broadcaster.indexOf('startJob(slug, tracks, playlist, signature, restartAttempt);');
  assert.notEqual(acquire, -1);
  assert.notEqual(write, -1);
  assert.notEqual(start, -1);
  assert.ok(acquire < write);
  assert.ok(write < start);
  assert.ok(broadcaster.includes("const child = spawn('ffmpeg', args"));
  assert.match(broadcaster, /Another broadcaster replica owns live mount/);
});

test('lock-session loss stops all local FFmpeg mounts and shutdown releases advisory locks', () => {
  assert.match(broadcaster, /onConnectionLost\(error\)/);
  assert.match(broadcaster, /stopJob\(slug, \{ releaseLock: false \}\)/);
  assert.match(broadcaster, /await lockManager\.close\(\)/);
  assert.match(broadcaster, /await lockManager\.verify\(\)/);
});

test('Docker smoke scales a second broadcaster and verifies it cannot claim the same mount', () => {
  assert.match(smoke, /ci_compose up --scale broadcaster=2 -d broadcaster/);
  assert.match(smoke, /Another broadcaster replica owns live mount \/cnu-radio/);
  assert.match(smoke, /ci_compose ps --status running -q broadcaster/);
  assert.doesNotMatch(smoke, /ci_compose logs --no-color broadcaster 2>&1 \| grep -q/);
});

test('runbook documents session-affine PostgreSQL requirements for broadcaster replicas', () => {
  assert.match(runbook, /session-level advisory lock/);
  assert.match(runbook, /transaction-pooling/i);
});


test('broadcaster retains mount ownership when an FFmpeg child cannot be confirmed stopped', () => {
  const start = broadcaster.indexOf('async function stopJob');
  const end = broadcaster.indexOf('function startJob', start);
  const stopJob = broadcaster.slice(start, end);
  const stopped = stopJob.lastIndexOf('if (!stopped)');
  const release = stopJob.indexOf('await lockManager.release(slug)', stopped);
  assert.ok(start >= 0 && end > start);
  assert.ok(stopJob.includes('await terminateJobChild(job)'));
  assert.ok(stopJob.includes('then(() => stopChild(child))'));
  assert.match(stopJob,/if \(job\.terminationPromise\) return job\.terminationPromise/);
  assert.ok(stopped >= 0 && release > stopped);
  assert.match(stopJob, /retaining broadcaster lock/);
  assert.match(stopJob, /job\.stopPromise = null/);
});


test('Docker smoke verifies lock-session loss and broadcaster recovery after PostgreSQL restart', () => {
  assert.match(smoke, /ci_compose stop db/);
  assert.match(smoke, /Broadcaster advisory-lock session lost/);
  assert.match(smoke, /ci_compose start db/);
  assert.match(smoke, /pg_isready/);
  assert.match(smoke, /Starting live mount \/cnu-radio/);
  assert.match(smoke, /Another broadcaster replica owns live mount \/cnu-radio/);
});


test('broadcaster requests FFmpeg progress and supervises stalled publishers', () => {
  assert.ok(broadcaster.includes("'-stats_period', String(PROGRESS_STATS_PERIOD_SECONDS)"));
  assert.ok(broadcaster.includes("'-progress', 'pipe:1', '-nostats'"));
  assert.ok(broadcaster.includes("stdio: ['ignore', 'pipe', 'ignore']"));
  assert.match(broadcaster, /createFfmpegProgressMonitor/);
  assert.match(broadcaster, /progressStalled/);
  assert.match(broadcaster, /requestStalledChildStop/);
  assert.match(broadcaster, /BROADCAST_PROGRESS_TIMEOUT_MS/);
  assert.match(broadcaster, /child\.stdout\.on\('data'/);
  assert.match(broadcaster, /child\.once\('close'/);
  assert.match(broadcaster, /job\.progressMonitor\?\.stop\(\)/);
});

test('a child process error alone does not mark the FFmpeg job exited', () => {
  const errorStart = broadcaster.indexOf("child.on('error'");
  const exitStart = broadcaster.indexOf("child.once('exit'", errorStart);
  assert.ok(errorStart >= 0 && exitStart > errorStart);
  assert.doesNotMatch(broadcaster.slice(errorStart, exitStart), /recordExit\(\)/);
  assert.match(broadcaster, /child\.once\('close'/);
});

test('Compose and the sample environment expose the bounded progress timeout', () => {
  assert.match(compose, /BROADCAST_PROGRESS_TIMEOUT_MS: \$\{BROADCAST_PROGRESS_TIMEOUT_MS:-45000\}/);
  assert.match(envExample, /^BROADCAST_PROGRESS_TIMEOUT_MS=45000$/m);
  assert.match(runbook, /BROADCAST_PROGRESS_TIMEOUT_MS/);
  assert.match(runbook, /45 seconds/);
});
