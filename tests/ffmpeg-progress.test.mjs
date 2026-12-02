import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS,
  createFfmpegProgressMonitor,
  createFfmpegProgressParser
} from '../apps/worker/src/ffmpeg-progress.js';

function fakeClock() {
  let current = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => current,
    setTimer(callback, delay) {
      const id = nextId++;
      timers.set(id, { callback, at: current + delay });
      return id;
    },
    clearTimer(id) { timers.delete(id); },
    advance(milliseconds) {
      const target = current + milliseconds;
      while (true) {
        const due = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        current = due[1].at;
        timers.delete(due[0]);
        due[1].callback();
      }
      current = target;
    },
    get pendingTimers() { return timers.size; }
  };
}

test('FFmpeg progress parser joins split chunks and emits complete immutable records', () => {
  const records = [];
  const parser = createFfmpegProgressParser({ onProgress: record => records.push(record) });
  assert.equal(parser.consume('frame=12\nout_time_ms=1000000\nprogress=cont'), 0);
  assert.equal(parser.consume('inue\nspeed=1.2x\nprogress=end\n'), 2);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], { frame: '12', out_time_ms: '1000000', progress: 'continue' });
  assert.deepEqual(records[1], { speed: '1.2x', progress: 'end' });
  assert.equal(Object.isFrozen(records[0]), true);
  assert.equal(parser.closed, false);
});

test('FFmpeg progress parser ignores malformed, unknown and invalid marker lines', () => {
  const records = [];
  const parser = createFfmpegProgressParser({ onProgress: record => records.push(record) });
  parser.consume('noise\n=missing-key\nsecret=not-retained\nprogress=invalid\nframe=4\nprogress=continue\n');
  assert.deepEqual(records, [{ frame: '4', progress: 'continue' }]);
});

test('FFmpeg progress parser bounds incomplete lines and field cardinality', () => {
  const parser = createFfmpegProgressParser();
  parser.consume('x'.repeat(100_000));
  assert.ok(parser.bufferedCharacters <= 2048);
  assert.equal(parser.droppedLines, 1);
  const records = [];
  const bounded = createFfmpegProgressParser({ onProgress: record => records.push(record) });
  const fields = Array.from({ length: 100 }, (_, index) => `custom_${index}=x`).join('\n');
  bounded.consume(`frame=1\n${fields}\nprogress=continue\n`);
  assert.deepEqual(records, [{ frame: '1', progress: 'continue' }]);
});

test('FFmpeg progress parser isolates callback errors and closes idempotently', () => {
  const errors = [];
  const parser = createFfmpegProgressParser({ onProgress: () => { throw new Error('observer failed'); }, onError: error => errors.push(error.message) });
  assert.equal(parser.consume('progress=continue\n'), 1);
  assert.deepEqual(errors, ['observer failed']);
  assert.equal(parser.close(), true);
  assert.equal(parser.close(), false);
  assert.equal(parser.consume('progress=end\n'), 0);
});

test('FFmpeg progress watchdog resets only on complete progress records', () => {
  const clock = fakeClock();
  const stalls = [];
  const progress = [];
  const monitor = createFfmpegProgressMonitor({
    timeoutMs: 1000,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    onProgress: record => progress.push(record),
    onStall: detail => stalls.push(detail)
  });
  assert.equal(monitor.start(), true);
  clock.advance(800);
  monitor.write('frame=1\nprogress=continue\n');
  assert.equal(progress.length, 1);
  clock.advance(999);
  assert.equal(stalls.length, 0);
  clock.advance(1);
  assert.equal(stalls.length, 1);
  assert.equal(stalls[0].elapsedMs, 1000);
  assert.equal(monitor.stalled, true);
  assert.equal(monitor.write('progress=continue\n'), 0);
  clock.advance(500);
  assert.equal(stalls.length, 1);
});

test('FFmpeg progress watchdog can stop cleanly before the timeout', () => {
  const clock = fakeClock();
  const stalls = [];
  const monitor = createFfmpegProgressMonitor({ timeoutMs: 1000, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, onStall: value => stalls.push(value) });
  monitor.start();
  clock.advance(50);
  assert.equal(monitor.stop(), true);
  assert.equal(monitor.stop(), false);
  assert.equal(clock.pendingTimers, 0);
  clock.advance(500);
  assert.equal(stalls.length, 0);
});

test('FFmpeg progress watchdog starts on first write and validates its timeout', () => {
  const clock = fakeClock();
  const stalls = [];
  const monitor = createFfmpegProgressMonitor({ timeoutMs: 1000, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, onStall: value => stalls.push(value) });
  assert.equal(monitor.started, false);
  monitor.write('progress=continue\n');
  assert.equal(monitor.started, true);
  assert.equal(monitor.lastProgressAt, 0);
  assert.equal(DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS, 45_000);
  for (const timeoutMs of [0, 999, 600_001, 1.5]) assert.throws(() => createFfmpegProgressMonitor({ timeoutMs }), /timeout/);
});
