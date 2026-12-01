import test from 'node:test';
import assert from 'node:assert/strict';
import { CORS_ALLOWED_HEADERS, CORS_ALLOWED_METHODS } from '../apps/api/src/http-policy.js';

test('CORS permits the custom filename header required by managed audio uploads', () => {
  const headers = CORS_ALLOWED_HEADERS.split(',').map(value => value.trim().toLowerCase());
  for (const required of ['authorization', 'content-type', 'x-company-id', 'x-audio-filename']) {
    assert.ok(headers.includes(required), 'missing CORS request header: ' + required);
  }
});

test('CORS exposes only the API methods used by the application', () => {
  assert.deepEqual(CORS_ALLOWED_METHODS.split(','), ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']);
});
