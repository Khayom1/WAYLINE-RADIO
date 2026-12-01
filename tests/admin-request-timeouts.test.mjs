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
  const requestTimeout = Number(source.split('body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(')[1]?.split(')')[0]);
  const statementTimeout = Number(server.split('statement_timeout:')[1]?.trim().split(',')[0]);
  assert.ok(Number.isFinite(requestTimeout));
  assert.ok(Number.isFinite(statementTimeout));
  assert.ok(requestTimeout > statementTimeout, 'the browser must not abort while a valid database query can still be running');
});
