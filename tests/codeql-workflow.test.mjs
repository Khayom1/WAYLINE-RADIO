import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(new URL('../.github/workflows/codeql.yml', import.meta.url), 'utf8');
const security = await readFile(new URL('../docs/SECURITY.md', import.meta.url), 'utf8');

test('CodeQL scans JavaScript and TypeScript on main updates and weekly', () => {
  assert.ok(workflow.includes('push:'));
  assert.ok(workflow.includes('pull_request:'));
  assert.ok(workflow.includes("cron: '23 4 * * 1'"));
  assert.ok(workflow.includes('workflow_dispatch:'));
  assert.ok(workflow.includes('languages: javascript-typescript'));
  assert.ok(workflow.includes('queries: security-extended'));
});

test('CodeQL workflow uses pinned actions and least-privilege analysis permissions', () => {
  assert.ok(workflow.includes('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1'));
  assert.equal(workflow.split('github/codeql-action/init@74c1aea9df7c0f02e9b7bfe4a8935abf2e5e3aa6').length - 1, 1);
  assert.equal(workflow.split('github/codeql-action/analyze@74c1aea9df7c0f02e9b7bfe4a8935abf2e5e3aa6').length - 1, 1);
  assert.ok(workflow.includes('contents: read'));
  assert.ok(workflow.includes('actions: read'));
  assert.ok(workflow.includes('security-events: write'));
  assert.ok(workflow.includes('persist-credentials: false'));
});

test('security documentation describes the automated CodeQL coverage', () => {
  assert.ok(security.includes('security-extended'));
  assert.ok(security.includes('CodeQL workflow'));
});
