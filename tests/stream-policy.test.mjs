import test from 'node:test';
import assert from 'node:assert/strict';
import { streamStatus, cancelStreamResponseBody, abortOnClientDisconnect } from '../apps/api/src/stream-policy.js';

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

test('stream proxy aborts pending upstream work when the client disconnects', async () => {
  const { EventEmitter } = await import('node:events');
  const request = new EventEmitter();
  const response = new EventEmitter();
  response.writableEnded = false;
  const controller = new AbortController();
  abortOnClientDisconnect(request, response, controller);
  response.emit('close');
  assert.equal(controller.signal.aborted, true);
  assert.match(controller.signal.reason.message, /Client disconnected/);
  assert.equal(request.listenerCount('aborted'), 0);
  assert.equal(response.listenerCount('close'), 0);
});

test('normal stream completion does not abort the upstream request', async () => {
  const { EventEmitter } = await import('node:events');
  const request = new EventEmitter();
  const response = new EventEmitter();
  response.writableEnded = true;
  const controller = new AbortController();
  abortOnClientDisconnect(request, response, controller);
  response.emit('close');
  assert.equal(controller.signal.aborted, false);
  assert.equal(request.listenerCount('aborted'), 0);
});
