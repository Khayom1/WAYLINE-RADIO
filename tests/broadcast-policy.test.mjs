import test from 'node:test';
import assert from 'node:assert/strict';
import { managedAudioPath, ffconcatFile, safeMount } from '../apps/worker/src/broadcast-policy.js';

test('managed audio paths accept only generated upload MP3 names', () => {
  const root = '/var/wayline-media';
  assert.equal(managedAudioPath('uploads/4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1.mp3', root),
    root + '/uploads/4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1.mp3');
  for (const path of ['../../etc/passwd', '/etc/passwd', 'uploads/song.mp3', 'uploads/' + 'a'.repeat(36) + '.wav']) {
    assert.equal(managedAudioPath(path, root), null);
  }
});

test('Icecast mount names are constrained before process launch', () => {
  assert.equal(safeMount('cnu-radio'), true);
  assert.equal(safeMount('etl-radio-2'), true);
  for (const value of ['', '../admin', 'has space', '-invalid', 'x'.repeat(81)]) assert.equal(safeMount(value), false);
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

function fakeChild({ exitOnTerm = false, exitOnKill = true } = {}) {
  const child = new EventEmitter();
  child.exitCode = null;
  child.signalCode = null;
  child.killed = false;
  child.signals = [];
  child.kill = signal => {
    child.signals.push(signal);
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
  await stopChild(child, { graceMs: 20, forceWaitMs: 20 });
  assert.deepEqual(child.signals, ['SIGTERM']);
});

test('broadcaster shutdown escalates to SIGKILL and always resolves within a bound', async () => {
  const child = fakeChild({ exitOnTerm: false, exitOnKill: true });
  await stopChild(child, { graceMs: 20, forceWaitMs: 20 });
  assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL']);
  const stuck = fakeChild({ exitOnTerm: false, exitOnKill: false });
  const started = Date.now();
  await stopChild(stuck, { graceMs: 20, forceWaitMs: 20 });
  assert.ok(Date.now() - started < 500);
});
