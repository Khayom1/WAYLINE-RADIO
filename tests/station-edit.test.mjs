import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/API.md', import.meta.url), 'utf8');

test('station reads expose a row version for optimistic concurrency', () => {
  assert.ok(server.includes("SELECT *,xmin::text AS row_version FROM stations WHERE company_id=$1"));
});

test('station updates compare the submitted version and reject racing writes', () => {
  assert.ok(server.includes("SELECT xmin::text AS row_version FROM stations WHERE id=$1 AND company_id=$2"));
  assert.ok(server.includes("AND xmin::text=$8 RETURNING *,xmin::text AS row_version"));
  assert.ok(server.includes("Station changed since it was loaded"));
  assert.ok(server.includes("Station changed while this edit was being saved"));
});

test('station editor sends the version it originally loaded', () => {
  assert.ok(dashboard.includes("row_version:reviewed.row_version"));
});

test('station API documents the stale-edit conflict contract', () => {
  assert.match(docs, /row_version.*HTTP 409/);
});
