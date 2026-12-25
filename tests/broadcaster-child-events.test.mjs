import * as rights from '../apps/worker/src/rights-fence.js';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const functions = source.slice(source.indexOf('async function stopJob('), source.indexOf('const BROADCAST_READINESS'));
assert.ok(functions.includes('function startJob('));

function fixture() {
  const child = new EventEmitter();
  child.exitCode = null;
  child.signalCode = null;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdout.setEncoding = child.stderr.setEncoding = () => {};
  const jobs = new Map(), records = [];
  let transitions = 0, released = 0, spawnOptions = null;
  const env = { ...rights,rightsNow:()=>0,catalogEpoch:0,expiredAtRead:new Map(),
    jobs, process: { env: { ICECAST_SOURCE_PASSWORD: 'fixture secret' } },
    ICECAST_HOST: 'fixture.invalid', ICECAST_PORT: 9000, SOURCE_PASSWORD: 'fixture secret', BITRATE: '64k',
    PROGRESS_STATS_PERIOD_SECONDS: 5, PROGRESS_TIMEOUT_MS: 20000,
    icecastOutputArgs: () => [],
    spawn(_file, _args, options) { spawnOptions = options; return child; },
    createFfmpegProgressMonitor: () => ({ start(){}, stop(){}, write(){} }),
    nextBroadcastRestartAttempt(attempt){ transitions++; return attempt + 1; },
    broadcastRestartDelayMs: () => 3000,
    redactSecret: value => value.replaceAll('fixture secret', '[redacted]'),
    async stopChild(target){
      target.signalCode = 'SIGTERM';
      target.emit('exit', null, 'SIGTERM');
      target.emit('close', null, 'SIGTERM');
      return true;
    },
    rm: async () => {},
    lockManager: { async release(){ released++; } },
    console: { log(){}, warn(...args){ records.push(args); }, error(...args){ records.push(args); } },
  };
  const result = vm.runInNewContext(functions + '\n({startJob,stopJob});', env);
  result.startJob('fixture', [{id:'synthetic',company:'fixture',audio_file_path:'inert',cutoff:null}], '/fixture/play', 'key');
  return { ...result, child, jobs, records, transitions: () => transitions, released: () => released, spawnOptions };
}

test('an error followed by close schedules one restart and never reports unreviewed process text', () => {
  const f = fixture();
  f.child.stderr.emit('data', 'opaque fixture text with unrelated sensitive values');
  f.child.emit('error', new Error('opaque fixture error text'));
  assert.equal(f.transitions(), 0, 'error alone cannot release the active child');
  assert.equal(f.jobs.get('fixture').child, f.child);
  f.child.emit('close', null, null);
  f.child.emit('exit', 1, null);
  assert.equal(f.transitions(), 1);
  assert.equal(f.jobs.get('fixture').child, null);
  assert.equal(f.released(), 0);
  assert.equal(f.records.length, 1);
  assert.equal(f.records[0][2].stage, 'startup');
  assert.doesNotMatch(JSON.stringify(f.records), /opaque fixture|sensitive values/);
  assert.equal(f.spawnOptions.stdio[2], 'ignore');
});

test('a running child exit and close produce one transition and one diagnostic', () => {
  const f = fixture();
  f.child.emit('spawn');
  f.child.emit('exit', 1, null);
  f.child.emit('close', 1, null);
  assert.equal(f.transitions(), 1);
  assert.equal(f.records.length, 1);
  assert.equal(f.records[0][2].stage, 'exited');
  assert.equal(f.records[0][2].code, 1);
  assert.equal(f.released(), 0);
});

test('intentional stop does not schedule a reconnect or log it as a failure', async () => {
  const f = fixture();
  f.child.emit('spawn');
  await f.stopJob('fixture');
  assert.equal(f.jobs.has('fixture'), false);
  assert.equal(f.released(), 1);
  assert.equal(f.transitions(), 0);
  assert.equal(f.records.length, 0);
});
