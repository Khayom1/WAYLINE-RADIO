import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CORS_ALLOWED_HEADERS, CORS_ALLOWED_METHODS, CORS_EXPOSED_HEADERS, CONTENT_SECURITY_POLICY } from '../apps/api/src/http-policy.js';
const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('CORS permits the custom filename header required by managed audio uploads', () => {
  const headers = CORS_ALLOWED_HEADERS.split(',').map(value => value.trim().toLowerCase());
  for (const required of ['authorization', 'content-type', 'x-company-id', 'x-audio-filename']) {
    assert.ok(headers.includes(required), 'missing CORS request header: ' + required);
  }
});

test('CORS permits HEAD requests supported by public audio and static routes', () => {
  assert.deepEqual(CORS_ALLOWED_METHODS.split(','), ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS']);
});

test('CORS exposes byte-range and inline-audio metadata to configured cross-origin clients', () => {
  assert.deepEqual(CORS_EXPOSED_HEADERS.split(','), ['Accept-Ranges', 'Content-Range', 'Content-Disposition']);
  assert.match(server, /res\\.setHeader\\('access-control-expose-headers',CORS_EXPOSED_HEADERS\\)/);
});

test('CSP allows the configured Google Fonts stylesheet and font files', () => {
  assert.match(CONTENT_SECURITY_POLICY, /style-src[^;]*https:\/\/fonts\.googleapis\.com/);
  assert.match(CONTENT_SECURITY_POLICY, /font-src[^;]*https:\/\/fonts\.gstatic\.com/);
  assert.match(CONTENT_SECURITY_POLICY, /object-src 'none'/);
  assert.match(CONTENT_SECURITY_POLICY, /frame-ancestors 'none'/);
});
