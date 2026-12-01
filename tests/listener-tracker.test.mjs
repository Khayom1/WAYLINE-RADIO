import test from 'node:test';
import assert from 'node:assert/strict';
import { createListenerTracker } from '../apps/api/src/listener-tracker.js';

test('listener tracker counts concurrent sessions independently per station', () => {
  const tracker = createListenerTracker();
  const stopFirst = tracker.start('station-a');
  const stopSecond = tracker.start('station-a');
  const stopOther = tracker.start('station-b');
  assert.equal(tracker.count('station-a'), 2);
  assert.equal(tracker.count('station-b'), 1);
  stopFirst();
  assert.equal(tracker.count('station-a'), 1);
  stopOther();
  assert.equal(tracker.count('station-b'), 0);
  stopSecond();
  assert.equal(tracker.count('station-a'), 0);
});

test('listener release is idempotent and empty identifiers are ignored', () => {
  const tracker = createListenerTracker();
  const stop = tracker.start('station-a');
  stop();
  stop();
  assert.equal(tracker.count('station-a'), 0);
  const ignored = tracker.start('');
  assert.equal(typeof ignored, 'function');
  ignored();
});
