const MAX_PROGRESS_BUFFER_CHARS = 16 * 1024;
const MAX_PROGRESS_LINE_CHARS = 2048;
const MAX_PROGRESS_FIELDS = 32;
const PROGRESS_FIELDS = new Set([
  'frame', 'fps', 'stream_0_0_q', 'bitrate', 'total_size', 'out_time_us',
  'out_time_ms', 'out_time', 'dup_frames', 'drop_frames', 'speed'
]);

export const DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS = 45_000;

export function createFfmpegProgressParser({ onProgress = () => {}, onError = () => {} } = {}) {
  if (typeof onProgress !== 'function' || typeof onError !== 'function') {
    throw new TypeError('FFmpeg progress callbacks must be functions.');
  }

  let pending = '';
  let fields = Object.create(null);
  let closed = false;
  let droppedLines = 0;

  function consume(chunk) {
    if (closed) return 0;
    const incoming = String(chunk ?? '');
    if (!incoming) return 0;

    pending += incoming;
    if (pending.length > MAX_PROGRESS_BUFFER_CHARS) {
      const tail = pending.slice(-MAX_PROGRESS_BUFFER_CHARS);
      const newline = tail.indexOf('\n');
      pending = newline >= 0 ? tail.slice(newline + 1) : '';
      droppedLines += 1;
    }

    let emitted = 0;
    let newline;
    while ((newline = pending.indexOf('\n')) !== -1) {
      let line = pending.slice(0, newline);
      pending = pending.slice(newline + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      if (line.length > MAX_PROGRESS_LINE_CHARS) {
        droppedLines += 1;
        continue;
      }

      const separator = line.indexOf('=');
      if (separator <= 0) continue;
      const key = line.slice(0, separator).trim();
      const value = line.slice(separator + 1).trim();

      if (key === 'progress') {
        if (value === 'continue' || value === 'end') {
          const snapshot = Object.freeze({ ...fields, progress: value });
          try { onProgress(snapshot); } catch (error) {
            try { onError(error); } catch {}
          }
          emitted += 1;
        }
        fields = Object.create(null);
        continue;
      }

      if (!PROGRESS_FIELDS.has(key) || value.length > MAX_PROGRESS_LINE_CHARS) continue;
      if (!Object.hasOwn(fields, key) && Object.keys(fields).length >= MAX_PROGRESS_FIELDS) continue;
      fields[key] = value;
    }
    return emitted;
  }

  function close() {
    if (closed) return false;
    closed = true;
    pending = '';
    fields = Object.create(null);
    return true;
  }

  return {
    consume,
    close,
    get bufferedCharacters() { return pending.length; },
    get droppedLines() { return droppedLines; },
    get closed() { return closed; }
  };
}

export function createFfmpegProgressMonitor({
  timeoutMs = DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS,
  onProgress = () => {},
  onStall = () => {},
  onError = () => {},
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout
} = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 600_000) {
    throw new RangeError('FFmpeg progress timeout must be an integer from 1000 to 600000 milliseconds.');
  }
  if (typeof onProgress !== 'function' || typeof onStall !== 'function' || typeof onError !== 'function') {
    throw new TypeError('FFmpeg progress monitor callbacks must be functions.');
  }
  if (typeof now !== 'function' || typeof setTimer !== 'function' || typeof clearTimer !== 'function') {
    throw new TypeError('FFmpeg progress monitor clock functions must be functions.');
  }

  let started = false;
  let stopped = false;
  let stalled = false;
  let timer = null;
  let lastProgressAt = null;
  let latestProgress = null;

  function reportCallbackError(error) {
    try { onError(error); } catch {}
  }

  function schedule() {
    if (timer !== null) clearTimer(timer);
    const elapsed = Math.max(0, now() - lastProgressAt);
    timer = setTimer(check, Math.max(1, timeoutMs - elapsed));
    timer?.unref?.();
  }

  function check() {
    timer = null;
    if (stopped || stalled || !started) return;
    const elapsedMs = Math.max(0, now() - lastProgressAt);
    if (elapsedMs >= timeoutMs) {
      stalled = true;
      parser.close();
      try {
        const result = onStall({ timeoutMs, elapsedMs, lastProgress: latestProgress });
        if (result && typeof result.catch === 'function') result.catch(reportCallbackError);
      } catch (error) {
        reportCallbackError(error);
      }
      return;
    }
    schedule();
  }

  const parser = createFfmpegProgressParser({
    onProgress(progress) {
      latestProgress = progress;
      lastProgressAt = now();
      try { onProgress(progress); } catch (error) { reportCallbackError(error); }
      if (started && !stopped && !stalled) schedule();
    },
    onError: reportCallbackError
  });

  function start() {
    if (started || stopped) return false;
    started = true;
    lastProgressAt = now();
    schedule();
    return true;
  }

  function write(chunk) {
    if (stopped || stalled) return 0;
    if (!started) start();
    return parser.consume(chunk);
  }

  function stop() {
    if (stopped) return false;
    stopped = true;
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    parser.close();
    return true;
  }

  return {
    start,
    write,
    stop,
    get started() { return started; },
    get stopped() { return stopped; },
    get stalled() { return stalled; },
    get lastProgressAt() { return lastProgressAt; },
    get latestProgress() { return latestProgress; }
  };
}
