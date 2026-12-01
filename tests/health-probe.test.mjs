import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('health probes cancel the Icecast response body after reading its status', () => {
  const start = server.indexOf("path==='/api/v1/health'");
  const end = server.indexOf("if(req.method==='POST'&&path==='/api/v1/auth/login')", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const route = server.slice(start, end);
  assert.match(route, /const response=await fetch\(ICECAST_URL\+'\/'/);
  assert.match(route, /await cancelStreamResponseBody\(response\)/);
});


test('live-mount status probes cancel non-success response bodies before failing', () => {
  const start = server.indexOf('async function loadLiveMounts');
  const end = server.indexOf('const liveMounts=', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const loader = server.slice(start, end);
  assert.match(loader, /if\(!response\.ok\)\{await cancelStreamResponseBody\(response\);throw new Error/);
});
