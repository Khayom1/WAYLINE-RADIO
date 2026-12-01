import test from 'node:test';
import assert from 'node:assert/strict';
import { signSession, verifySession } from '../apps/api/src/session.js';

const secret = 'wayline-test-secret-0123456789abcdef';
const now = Date.UTC(2026, 0, 1, 0, 0, 0);

test('session tokens round-trip signed claims', () => {
  const claims = { sub: 'user-123', exp: Math.floor(now / 1000) + 900 };
  assert.deepEqual(verifySession(signSession(claims, secret), secret, now), claims);
});

test('session verification rejects a changed signature and wrong secret', () => {
  const token = signSession({ sub: 'user-123', exp: Math.floor(now / 1000) + 900 }, secret);
  const [body, signature] = token.split('.');
  const replacement = signature[0] === 'A' ? 'B' : 'A';
  assert.throws(() => verifySession(body + '.' + replacement + signature.slice(1), secret, now), /Invalid token/);
  assert.throws(() => verifySession(token, secret + '-wrong', now), /Invalid token/);
});

test('session verification rejects malformed tokens and extra segments', () => {
  for (const token of ['', 'missing-signature', 'a.b.c', 'a.!']) {
    assert.throws(() => verifySession(token, secret, now), /Invalid token/);
  }
});

test('session verification rejects expired and non-numeric expiry claims', () => {
  const expired = signSession({ sub: 'user-123', exp: Math.floor(now / 1000) }, secret);
  const invalidExpiry = signSession({ sub: 'user-123', exp: 'never' }, secret);
  assert.throws(() => verifySession(expired, secret, now), /Session expired/);
  assert.throws(() => verifySession(invalidExpiry, secret, now), /Session expired/);
});

test('session signing and verification require a sufficiently strong secret', () => {
  assert.throws(() => signSession({ exp: 1 }, 'short'), /at least 32 characters/);
  assert.throws(() => verifySession('a.b', 'short', now), /at least 32 characters/);
});
