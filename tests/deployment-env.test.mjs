import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const env = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/DEPLOYMENT.md', import.meta.url), 'utf8');

test('sample PostgreSQL credentials stay synchronized between server and client URLs', () => {
  const password = env.match(/^POSTGRES_PASSWORD=(.+)$/m)?.[1];
  const urlPassword = env.match(/^DATABASE_URL=postgresql:\/\/wayline:([^@]+)@db:/m)?.[1];
  assert.ok(password);
  assert.equal(urlPassword, password);
  assert.match(env, /^# PGSSLMODE=require$/m);
  assert.match(env, /^TRUST_PROXY_HOPS=1$/m);
  assert.match(docs, /password portion of .*DATABASE_URL.* to the same value/);
  assert.match(docs, /PGSSLMODE=require/);
  assert.match(docs, /TRUST_PROXY_HOPS=1/);
});
