import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('administration JSON and login requests have bounded network timeouts', () => {
  assert.match(source, /body:data===undefined\?undefined:JSON\.stringify\(data\),signal:AbortSignal\.timeout\(35000\)/);
  assert.match(source, /body:JSON\.stringify\(\{email,password\}\),signal:AbortSignal\.timeout\(15000\)/);
});

test('managed audio uploads allow time for bounded server-side normalization', () => {
  assert.match(source, /body:file,signal:AbortSignal\.timeout\(300000\)/);
});


test('admin JSON requests outlive the API database statement timeout', () => {
  assert.ok(source.includes('signal:AbortSignal.timeout(35000)'));
  assert.ok(server.includes('statement_timeout: 30000'));
  assert.ok(35000 > 30000, 'the browser must not abort while a valid database query can still be running');
});
