import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { audioExtension, hasAudioSignature, normalizationArgs, storeAudio, MAX_AUDIO_BYTES, MAX_AUDIO_DURATION_SECONDS } from '../apps/api/src/media.js';

const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]);

function request(buffer, contentType = 'audio/mpeg', filename = 'track.mp3') {
  const stream = Readable.from([buffer]);
  stream.headers = { 'content-type': contentType, 'x-audio-filename': filename, 'content-length': String(buffer.length) };
  return stream;
}

test('audio MIME and signature checks reject mismatched uploads', () => {
  assert.equal(audioExtension('audio/mpeg'), '.mp3');
  assert.equal(audioExtension('application/octet-stream', 'track.wav'), '.wav');
  assert.equal(audioExtension('application/octet-stream', 'track.exe'), null);
  assert.equal(hasAudioSignature(mp3.subarray(0, 16), '.mp3'), true);
  assert.equal(hasAudioSignature(Buffer.from('not audio data'), '.mp3'), false);
});

test('audio upload enforces the byte limit before normalization', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-'));
  try {
    const oversized = request(Buffer.alloc(MAX_AUDIO_BYTES + 1, 1));
    await assert.rejects(storeAudio(oversized, directory, { normalize: async () => {} }), error => error.status === 413);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('valid upload is stored only after normalization and temporary source is removed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-'));
  try {
    const result = await storeAudio(request(mp3), directory, {
      probeDuration: async () => 30,
      normalize: async (_input, output) => writeFile(output, Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]))
    });
    assert.match(result.path, /^uploads\/[a-f0-9-]{36}\.mp3$/i);
    assert.equal(result.mime, 'audio/mpeg');
    assert.equal(result.size, 2048);
    assert.equal((await readFile(join(directory, result.path))).length, 2048);
    const uploads = await (await import('node:fs/promises')).readdir(join(directory, 'uploads'));
    assert.equal(uploads.length, 1);
    assert.ok(uploads[0].endsWith('.mp3'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('audio normalization limits concurrent uploads and releases capacity after completion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-concurrency-'));
  let started = 0;
  let release;
  let notifyStarted;
  const gate = new Promise(resolve => { release = resolve; });
  const bothStarted = new Promise(resolve => { notifyStarted = resolve; });
  const normalize = async (_input, output) => {
    started += 1;
    if (started === 2) notifyStarted();
    await gate;
    await writeFile(output, mp3);
  };
  try {
    const first = storeAudio(request(mp3), directory, { probeDuration: async () => 30, normalize });
    const second = storeAudio(request(mp3), directory, { probeDuration: async () => 30, normalize });
    await bothStarted;
    const rejected = request(mp3);
    await assert.rejects(
      storeAudio(rejected, directory, { probeDuration: async () => 30, normalize }),
      error => error.status === 429 && error.retryAfterSeconds === 5 && /Too many audio uploads/.test(error.message)
    );
    release();
    const results = await Promise.all([first, second]);
    assert.equal(results.length, 2);
    const retry = await storeAudio(request(mp3), directory, {
      probeDuration: async () => 30,
      normalize: async (_input, output) => writeFile(output, mp3)
    });
    assert.equal(retry.size, mp3.length);
  } finally {
    release?.();
    await rm(directory, { recursive: true, force: true });
  }
});

test('audio normalization failures do not expose internal FFmpeg diagnostics', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-errors-'));
  try {
    await assert.rejects(
      storeAudio(request(mp3), directory, {
        probeDuration: async () => 30,
        normalize: async () => { throw new Error('ffmpeg leaked /var/private/secrets and codec internals'); }
      }),
      error => error.status === 422 &&
        error.message === 'Audio file could not be processed.' &&
        !error.message.includes('/var/private')
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('FFmpeg normalization enforces the broadcast-compatible MP3 format and duration cap', () => {
  const args = normalizationArgs('/tmp/source.wav', '/tmp/normalized.mp3');
  const option = name => args[args.indexOf(name) + 1];
  assert.equal(option('-c:a'), 'libmp3lame');
  assert.equal(option('-b:a'), '128k');
  assert.equal(option('-ar'), '44100');
  assert.equal(option('-ac'), '2');
  assert.equal(Number(option('-t')), 3600);
  assert.ok(args.includes('-map_metadata') && option('-map_metadata') === '-1');
  assert.ok(args.includes('-vn'), 'video streams must be removed');
});


test('audio longer than one hour is rejected instead of being silently truncated', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-duration-'));
  let normalized = false;
  try {
    await assert.rejects(storeAudio(request(mp3), directory, {
      probeDuration: async () => MAX_AUDIO_DURATION_SECONDS + 0.01,
      normalize: async () => { normalized = true; }
    }), error => error.status === 413 && /60-minute duration limit/.test(error.message));
    assert.equal(normalized, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('audio at the configured duration limit can be normalized', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-duration-'));
  try {
    const result = await storeAudio(request(mp3), directory, {
      probeDuration: async () => MAX_AUDIO_DURATION_SECONDS,
      normalize: async (_input, output) => writeFile(output, mp3)
    });
    assert.equal(result.size, mp3.length);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});


test('duration probing discards unneeded stderr so malformed files cannot block on a full pipe', async () => {
  const mediaSource = await readFile(new URL('../apps/api/src/media.js', import.meta.url), 'utf8');
  assert.match(mediaSource, /-show_entries', 'format=duration'/);
  assert.match(mediaSource, /stdio: \['ignore', 'pipe', 'ignore'\]/);
});


test('audio processing timeouts are reported as service failures rather than invalid media', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-audio-timeout-'));
  try {
    await assert.rejects(storeAudio(request(mp3), directory, {
      probeDuration: async () => 30,
      normalize: async () => { throw Object.assign(new Error('Audio processing timed out.'), { status: 503 }); }
    }), error => error.status === 503 && error.message === 'Audio processing timed out.');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
