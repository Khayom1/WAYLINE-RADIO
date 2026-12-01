import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTtsEndpoint, validateTtsAudio, cancelTtsResponseBody, ttsRetryDelayMs } from '../apps/worker/src/tts-policy.js';

test('TTS endpoint accepts credential-free HTTPS provider URLs', () => {
  assert.equal(validateTtsEndpoint('https://api.example.org/v1/audio'), 'https://api.example.org/v1/audio');
  assert.equal(validateTtsEndpoint(''), '');
});

test('TTS endpoint rejects cleartext transport and embedded credentials', () => {
  for (const value of ['http://api.example.org/v1/audio', 'https://user:secret@api.example.org/v1/audio', 'not a URL']) {
    assert.throws(() => validateTtsEndpoint(value), /HTTPS/);
  }
});

test('TTS audio accepts MPEG responses with a valid MP3 signature', () => {
  const audio = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]);
  assert.equal(validateTtsAudio('audio/mpeg; charset=binary', audio), audio);
  const frame = Buffer.concat([Buffer.from([0xff, 0xfb]), Buffer.alloc(2046)]);
  assert.equal(validateTtsAudio('audio/mp3', frame), frame);
});

test('TTS audio rejects JSON, HTML, truncated data and false MP3 MIME responses', () => {
  const fakeAudio = Buffer.concat([Buffer.from('<html>'), Buffer.alloc(2048)]);
  assert.throws(() => validateTtsAudio('text/html', fakeAudio), /MP3 audio/);
  assert.throws(() => validateTtsAudio('audio/mpeg', fakeAudio), /MP3 signature/);
  assert.throws(() => validateTtsAudio('audio/mpeg', Buffer.from('ID3')), /too small/);
  assert.throws(() => validateTtsAudio('application/octet-stream', Buffer.alloc(2048)), /MP3 audio/);
});


test('TTS response cancellation releases rejected and oversized response bodies', async () => {
  let cancellations = 0;
  await cancelTtsResponseBody({ body: { cancel: async () => { cancellations += 1; } } });
  assert.equal(cancellations, 1);
  await cancelTtsResponseBody({ body: { cancel: async () => { throw new Error('already closed'); } } });
  await cancelTtsResponseBody(null);
  assert.equal(cancellations, 1);
});

test('TTS retry delay grows exponentially and caps at one hour', () => {
  assert.equal(ttsRetryDelayMs(0), 60_000);
  assert.equal(ttsRetryDelayMs(1), 120_000);
  assert.equal(ttsRetryDelayMs(2), 240_000);
  assert.equal(ttsRetryDelayMs(5), 1_920_000);
  assert.equal(ttsRetryDelayMs(6), 3_600_000);
  assert.equal(ttsRetryDelayMs(99), 3_600_000);
});

test('invalid TTS attempt counts use the first retry interval', () => {
  assert.equal(ttsRetryDelayMs(-10), 60_000);
  assert.equal(ttsRetryDelayMs(NaN), 60_000);
  assert.equal(ttsRetryDelayMs('invalid'), 60_000);
});
