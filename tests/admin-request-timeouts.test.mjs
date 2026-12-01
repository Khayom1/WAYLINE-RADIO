import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('administration JSON and login requests have bounded network timeouts', () => {
  assert.match(source, /body:data===undefined\?undefined:JSON\.stringify\(data\),signal:AbortSignal\.timeout\(15000\)/);
  assert.match(source, /body:JSON\.stringify\(\{email,password\}\),signal:AbortSignal\.timeout\(15000\)/);
});

test('managed audio uploads allow time for bounded server-side normalization', () => {
  assert.match(source, /body:file,signal:AbortSignal\.timeout\(300000\)/);
});
