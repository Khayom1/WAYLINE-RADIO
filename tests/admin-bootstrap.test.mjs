import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bootstrap = await readFile(new URL('../scripts/create-admin.mjs', import.meta.url), 'utf8');
const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('administrator bootstrap honors the same PostgreSQL TLS mode as the API', () => {
  assert.match(bootstrap, /ssl:\s*process\.env\.PGSSLMODE\s*===\s*'require'\s*\?\s*\{\s*rejectUnauthorized:\s*true\s*\}\s*:\s*undefined/);
  assert.match(server, /ssl:process\.env\.PGSSLMODE==='require'\?\{rejectUnauthorized:true\}:undefined/);
});

test('administrator bootstrap fails fast on database connection and statement timeouts', () => {
  assert.match(bootstrap, /connectionTimeoutMillis:\s*5000/);
  assert.match(bootstrap, /idleTimeoutMillis:\s*30000/);
  assert.match(bootstrap, /statement_timeout:\s*30000/);
});
