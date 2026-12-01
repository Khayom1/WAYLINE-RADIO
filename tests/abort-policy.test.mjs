import test from 'node:test';
import assert from 'node:assert/strict';
import { combineAbortSignals } from '../apps/worker/src/abort-policy.js';

test('combined abort signal follows any parent signal and preserves its reason', () => {
  const first = new AbortController();
  const second = new AbortController();
  const combined = combineAbortSignals([first.signal, second.signal]);
  const reason = new Error('worker stopping');
  second.abort(reason);
  assert.equal(combined.signal.aborted, true);
  assert.equal(combined.signal.reason, reason);
  combined.dispose();
});

test('combined abort signal propagates an already-aborted parent', () => {
  const parent = new AbortController();
  parent.abort(new Error('already stopped'));
  const combined = combineAbortSignals([parent.signal]);
  assert.equal(combined.signal.aborted, true);
  assert.match(combined.signal.reason.message, /already stopped/);
  combined.dispose();
});

test('disposing a combined signal removes parent listeners', () => {
  const parent = new AbortController();
  const combined = combineAbortSignals([parent.signal]);
  combined.dispose();
  parent.abort();
  assert.equal(combined.signal.aborted, false);
});
