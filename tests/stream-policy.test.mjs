import test from 'node:test';
import assert from 'node:assert/strict';
import { streamStatus, cancelStreamResponseBody } from '../apps/api/src/stream-policy.js';

test('managed stations report live state from their Icecast mount', () => {
  assert.deepEqual(streamStatus('', true), { stream_type: 'managed', stream_status: 'live', is_live: true });
  assert.deepEqual(streamStatus(null, false), { stream_type: 'managed', stream_status: 'offline', is_live: false });
});

test('external stations are configured but their live state remains unknown', () => {
  assert.deepEqual(streamStatus('https://radio.example/live', true), {
    stream_type: 'external', stream_status: 'configured', is_live: null
  });
  assert.deepEqual(streamStatus('https://radio.example/live', false), {
    stream_type: 'external', stream_status: 'configured', is_live: null
  });
});

test('failed upstream stream responses release their bodies', async () => {
  let cancelled = 0;
  await cancelStreamResponseBody({ body: { cancel: async () => { cancelled += 1; } } });
  assert.equal(cancelled, 1);
  await cancelStreamResponseBody({ body: { cancel: async () => { throw new Error('already closed'); } } });
  await cancelStreamResponseBody(null);
  assert.equal(cancelled, 1);
});
