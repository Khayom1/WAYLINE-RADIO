import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTtsEndpoint } from '../apps/worker/src/tts-policy.js';

test('TTS endpoint accepts credential-free HTTPS provider URLs', () => {
  assert.equal(validateTtsEndpoint('https://api.example.org/v1/audio'), 'https://api.example.org/v1/audio');
  assert.equal(validateTtsEndpoint(''), '');
});

test('TTS endpoint rejects cleartext transport and embedded credentials', () => {
  for (const value of ['http://api.example.org/v1/audio', 'https://user:secret@api.example.org/v1/audio', 'not a URL']) {
    assert.throws(() => validateTtsEndpoint(value), /HTTPS/);
  }
});
