import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyLoginPassword, verifyPassword } from '../apps/api/src/password.js';

test('password hashes use a random hexadecimal salt and a 64-byte scrypt digest', () => {
  const first = hashPassword('correct horse battery staple');
  const second = hashPassword('correct horse battery staple');
  assert.match(first, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.notEqual(first, second);
});

test('password verification compares derived keys without blocking the caller', async () => {
  const stored = hashPassword('WAYLINE secure password');
  const result = verifyPassword('WAYLINE secure password', stored);
  assert.equal(typeof result.then, 'function');
  assert.equal(await result, true);
  assert.equal(await verifyPassword('wrong password', stored), false);
});

test('password verification rejects malformed stored hashes', async () => {
  for (const value of ['', 'not-a-hash', 'bad:' + 'a'.repeat(128), 'a'.repeat(32) + ':xyz']) {
    assert.equal(await verifyPassword('anything', value), false);
  }
});


test('login password checks use a valid dummy hash for unknown or malformed accounts', async () => {
  assert.equal(await verifyLoginPassword('wrong password', null), false);
  assert.equal(await verifyLoginPassword('wrong password', ''), false);
  assert.equal(await verifyLoginPassword('wrong password', 'malformed-hash'), false);
  const stored = hashPassword('correct login password');
  assert.equal(await verifyLoginPassword('correct login password', stored), true);
  assert.equal(await verifyLoginPassword('wrong password', stored), false);
});
