import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('audio upload throttling exposes Retry-After to clients', () => {
  const start = server.indexOf("if(req.method==='POST'&&pathTrackAudioId)");
  const end = server.indexOf("if(req.method==='DELETE'&&pathTrackId)", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const route = server.slice(start, end);
  assert.match(route, /Number\.isInteger\(error\.retryAfterSeconds\)/);
  assert.match(route, /res\.setHeader\('retry-after',String\(error\.retryAfterSeconds\)\)/);
  assert.match(route, /return fail\(res,error\.status\|\|400/);
});
