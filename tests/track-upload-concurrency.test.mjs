import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('track audio uploads use an active-track and previous-path guard to reject stale concurrent uploads', () => {
  const start = server.indexOf("if(req.method==='POST'&&pathTrackAudioId)");
  const end = server.indexOf("if(req.method==='DELETE'&&pathTrackId)", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const route = server.slice(start, end);
  assert.match(route, /WHERE id=\$4 AND company_id=\$5 AND is_active=true AND audio_file_path IS NOT DISTINCT FROM \$6 RETURNING \*/);
  assert.match(route, /existing\.rows\[0\]\.audio_file_path\?\?null/);
  assert.match(route, /Track changed while audio was uploading/);
  assert.match(route, /await rm\(upload\.file,\{force:true\}\)/);
});
