import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LoginThrottle, clientAddress, retryAfterSeconds, readLoginBody } from '../apps/api/src/login-throttle.js';

test('login attempts are limited within a fixed window and reset after expiry', () => {
  const limiter = new LoginThrottle({ limit: 3, windowMs: 1000 });
  assert.equal(limiter.check('198.51.100.1', 0).allowed, true);
  limiter.recordFailure('198.51.100.1', 0);
  limiter.recordFailure('198.51.100.1', 100);
  assert.equal(limiter.check('198.51.100.1', 200).remaining, 1);
  limiter.recordFailure('198.51.100.1', 300);
  assert.equal(limiter.check('198.51.100.1', 400).allowed, false);
  assert.equal(limiter.check('198.51.100.1', 1000).allowed, true);
});

test('the limiter bounds memory and evicts the oldest active key', () => {
  const limiter = new LoginThrottle({ limit: 2, windowMs: 1000, maxEntries: 2 });
  limiter.recordFailure('first', 1);
  limiter.recordFailure('second', 2);
  limiter.recordFailure('third', 3);
  assert.equal(limiter.size, 2);
  assert.equal(limiter.check('first', 3).allowed, true);
  assert.equal(limiter.check('third', 3).remaining, 1);
});

test('expired keys are reinserted as newest before FIFO eviction', () => {
  const limiter = new LoginThrottle({ limit: 3, windowMs: 1000, maxEntries: 2 });
  limiter.recordFailure('first', 0);
  limiter.recordFailure('second', 500);
  limiter.recordFailure('first', 1000);
  limiter.recordFailure('third', 1001);
  assert.equal(limiter.size, 2);
  assert.equal(limiter.check('second', 1001).remaining, 3);
  assert.equal(limiter.check('first', 1001).remaining, 2);
  assert.equal(limiter.check('third', 1001).remaining, 2);
});

test('forwarded addresses are ignored unless a trusted proxy hop is configured', () => {
  const request = {
    socket: { remoteAddress: '172.20.0.4' },
    headers: { 'x-forwarded-for': '203.0.113.99, 198.51.100.12' }
  };
  assert.equal(clientAddress(request), '172.20.0.4');
  assert.equal(clientAddress(request, 1), '198.51.100.12');
  assert.equal(clientAddress(request, 2), '203.0.113.99');
  assert.equal(clientAddress(request, 3), '172.20.0.4');
});

test('Retry-After values are rounded up to whole seconds and never zero', () => {
  assert.equal(retryAfterSeconds(0), 1);
  assert.equal(retryAfterSeconds(1), 1);
  assert.equal(retryAfterSeconds(1000), 1);
  assert.equal(retryAfterSeconds(1001), 2);
  assert.equal(retryAfterSeconds(2500), 3);
  assert.equal(retryAfterSeconds(Number.NaN), 1);
});

test('malformed login bodies count toward the client rate limit and preserve parser errors', async () => {
  const limiter = new LoginThrottle({ limit: 2, windowMs: 1000 });
  const parseError = new Error('Malformed JSON');
  await assert.rejects(readLoginBody(async () => { throw parseError; }, limiter, 'client', 100), error => error === parseError);
  assert.equal(limiter.check('client', 100).remaining, 1);
  await assert.rejects(readLoginBody(async () => { throw parseError; }, limiter, 'client', 200), error => error === parseError);
  assert.equal(limiter.check('client', 200).allowed, false);
});

test('the login route records malformed body failures before validating credentials', async () => {
  const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
  assert.match(server, /readLoginBody\(\(\)=>bodyJson\(req\),loginThrottle,ip,now\)/);
});


test('expired-entry pruning is amortized instead of scanning the map on every failure', () => {
  const limiter = new LoginThrottle({ limit: 3, windowMs: 1000, maxEntries: 10 });
  limiter.recordFailure('expired', 0);
  limiter.recordFailure('active', 500);
  assert.equal(limiter.entries.has('expired'), true);
  limiter.recordFailure('fresh', 999);
  assert.equal(limiter.entries.has('expired'), true);
  limiter.recordFailure('new-window', 1000);
  assert.equal(limiter.entries.has('expired'), false);
  assert.equal(limiter.entries.has('active'), true);
  assert.equal(limiter.entries.has('fresh'), true);
});


test('a recently expired bucket moves to the newest FIFO position before bounded eviction', () => {
  const limiter = new LoginThrottle({ limit: 3, windowMs: 120_000, maxEntries: 2 });
  limiter.recordFailure('recently-active', 0);
  limiter.recordFailure('older-peer', 60_001);
  // The 60-second prune ran at 60,001; the first bucket expires at 120,000,
  // just before the next scheduled prune at 120,001.
  limiter.recordFailure('recently-active', 120_000);
  limiter.recordFailure('new-peer', 120_000);
  assert.equal(limiter.size, 2);
  assert.equal(limiter.check('recently-active', 120_000).remaining, 2);
  assert.equal(limiter.check('older-peer', 120_000).remaining, 3);
  assert.equal(limiter.check('new-peer', 120_000).remaining, 2);
});
