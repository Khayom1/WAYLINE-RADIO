import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { managedAudioPath, resolveManagedAudioFile, ffconcatFile, safeMount, icecastOutputTarget, icecastOutputArgs, redactSecret } from '../apps/worker/src/broadcast-policy.js';

const broadcaster = await readFile(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const audioId = '4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';
const audioPath = 'uploads/' + audioId + '.mp3';
const validMp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045, 1)]);

test('managed audio paths accept only generated upload MP3 names', () => {
  const root = '/var/wayline-media';
  assert.equal(managedAudioPath(audioPath, root), root + '/' + audioPath);
  for (const path of ['../../etc/passwd', '/etc/passwd', 'uploads/song.mp3', 'uploads/' + 'a'.repeat(36) + '.wav']) {
    assert.equal(managedAudioPath(path, root), null);
  }
});

test('broadcaster resolves regular managed audio files inside the canonical media root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-broadcast-root-'));
  try {
    await mkdir(join(root, 'uploads'), { recursive: true });
    await writeFile(join(root, audioPath), validMp3);
    const resolved = await resolveManagedAudioFile(audioPath, root);
    assert.equal(resolved.file, join(root, audioPath));
    assert.equal(resolved.info.size, validMp3.length);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('broadcaster rejects managed audio symlinks that escape the media root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-broadcast-root-'));
  const outside = await mkdtemp(join(tmpdir(), 'wayline-broadcast-outside-'));
  try {
    await mkdir(join(root, 'uploads'), { recursive: true });
    const external = join(outside, 'private.mp3');
    await writeFile(external, validMp3);
    await symlink(external, join(root, audioPath));
    assert.equal(await resolveManagedAudioFile(audioPath, root), null);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('broadcaster rejects an uploads directory symlink that escapes the media root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-broadcast-root-'));
  const outside = await mkdtemp(join(tmpdir(), 'wayline-broadcast-outside-'));
  try {
    await writeFile(join(outside, audioId + '.mp3'), validMp3);
    await symlink(outside, join(root, 'uploads'));
    assert.equal(await resolveManagedAudioFile(audioPath, root), null);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('broadcaster rejects missing, undersized and invalid managed audio files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-broadcast-root-'));
  try {
    await mkdir(join(root, 'uploads'), { recursive: true });
    assert.equal(await resolveManagedAudioFile(audioPath, root), null);
    await writeFile(join(root, audioPath), Buffer.from('ID3'));
    assert.equal(await resolveManagedAudioFile(audioPath, root), null);
    assert.equal(await resolveManagedAudioFile('../../etc/passwd', root), null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Icecast mount names are constrained before process launch', () => {
  assert.equal(safeMount('cnu-radio'), true);
  assert.equal(safeMount('etl-radio-2'), true);
  for (const value of ['', '../admin', 'has space', '-invalid', 'x'.repeat(81)]) assert.equal(safeMount(value), false);
});

test('Icecast source passwords are passed separately from the output URL', () => {
  const password = 'test-source-secret_123';
  const args = icecastOutputArgs({ host: 'icecast', port: 8000, mount: 'cnu-radio', password });
  assert.deepEqual(args, ['-content_type', 'audio/mpeg', '-password', password, '-f', 'mp3', 'icecast://source@icecast:8000/cnu-radio']);
  assert.equal(icecastOutputTarget('icecast', 8000, 'cnu-radio'), 'icecast://source@icecast:8000/cnu-radio');
  assert.doesNotMatch(args.at(-1), /test-source-secret/);
  assert.throws(() => icecastOutputTarget('icecast', 70000, 'cnu-radio'), /valid Icecast/);
  assert.throws(() => icecastOutputTarget('icecast', 8000, '../admin'), /valid Icecast/);
});

test('broadcaster removes source credentials from the child environment and redacts diagnostics', () => {
  assert.match(broadcaster, /delete childEnv\.ICECAST_SOURCE_PASSWORD/);
  assert.match(broadcaster, /stdio: \['ignore', 'pipe', 'ignore'\]/);
  assert.doesNotMatch(broadcaster, /child\.stderr\.on\('data'/);
  assert.match(broadcaster, /icecastOutputArgs\(\{ host: ICECAST_HOST, port: ICECAST_PORT, mount: slug, password: SOURCE_PASSWORD \}\)/);
  assert.match(broadcaster, /resolveManagedAudioFile\(track\.audio_file_path, MEDIA_DIR\)/);
  assert.doesNotMatch(broadcaster, /icecast:\/\/source:' \+ encodeURIComponent\(SOURCE_PASSWORD\)/);
});

test('FFmpeg diagnostic redaction removes every occurrence of the configured password', () => {
  assert.equal(redactSecret('auth failed: secret; retrying secret', 'secret'), 'auth failed: [redacted]; retrying [redacted]');
  assert.equal(redactSecret('no credential present', ''), 'no credential present');
});

test('FFmpeg concat paths escape quote and backslash characters', () => {
  const expected = [
    "file '/var/audio/a.mp3'",
    "file '/var/audio/it'\\''s.mp3'",
    "file '/var/audio/a\\\\b.mp3'"
  ].join('\n') + '\n';
  assert.equal(ffconcatFile(['/var/audio/a.mp3', "/var/audio/it's.mp3", '/var/audio/a\\b.mp3']), expected);
});

import { EventEmitter } from 'node:events';
import { stopChild } from '../apps/worker/src/broadcast-policy.js';

function fakeChild({ exitOnTerm = false, exitOnKill = true, throwOnTerm = false, throwOnKill = false, alreadyExited = false } = {}) {
  const child = new EventEmitter();
  child.exitCode = alreadyExited ? 0 : null;
  child.signalCode = null;
  child.killed = false;
  child.signals = [];
  child.kill = signal => {
    child.signals.push(signal);
    if (signal === 'SIGTERM' && throwOnTerm) throw new Error('SIGTERM failed');
    if (signal === 'SIGKILL' && throwOnKill) throw new Error('SIGKILL failed');
    child.killed = true;
    const shouldExit = signal === 'SIGTERM' ? exitOnTerm : exitOnKill;
    if (shouldExit) setImmediate(() => {
      child.exitCode = signal === 'SIGTERM' ? 0 : null;
      child.signalCode = signal === 'SIGKILL' ? 'SIGKILL' : null;
      child.emit('exit', child.exitCode, child.signalCode);
      child.emit('close', child.exitCode, child.signalCode);
    });
    return true;
  };
  return child;
}

test('broadcaster shutdown waits for graceful process exit before escalating', async () => {
  const child = fakeChild({ exitOnTerm: true });
  assert.equal(await stopChild(child, { graceMs: 20, forceWaitMs: 20 }), true);
  assert.deepEqual(child.signals, ['SIGTERM']);
});

test('broadcaster shutdown escalates to SIGKILL and always resolves within a bound', async () => {
  const child = fakeChild({ exitOnTerm: false, exitOnKill: true });
  await stopChild(child, { graceMs: 20, forceWaitMs: 20 });
  assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL']);
  const stuck = fakeChild({ exitOnTerm: false, exitOnKill: false });
  const started = Date.now();
  assert.equal(await stopChild(stuck, { graceMs: 20, forceWaitMs: 20 }), false);
  assert.ok(Date.now() - started < 500);
});


test('broadcaster shutdown keeps escalation active when kill calls throw', async () => {
  const child = fakeChild({ exitOnTerm: false, exitOnKill: true, throwOnTerm: true });
  assert.equal(await stopChild(child, { graceMs: 20, forceWaitMs: 20 }), true);
  assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL']);
  const stuck = fakeChild({ exitOnTerm: false, exitOnKill: false, throwOnTerm: true, throwOnKill: true });
  assert.equal(await stopChild(stuck, { graceMs: 20, forceWaitMs: 20 }), false);
});

test('broadcaster shutdown treats an already exited child as stopped without signalling it', async () => {
  const child = fakeChild({ alreadyExited: true });
  assert.equal(await stopChild(child), true);
  assert.deepEqual(child.signals, []);
});
