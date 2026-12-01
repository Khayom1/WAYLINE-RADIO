import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const compose = await readFile(new URL('../docker-compose.yml', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/API.md', import.meta.url), 'utf8');

test('API health remains ready when PostgreSQL is connected even if Icecast is offline', () => {
  assert.match(server, /await pool\.query\('SELECT 1'\);let icecast='unavailable'/);
  assert.match(server, /return json\(res,200,\{ok:true,service:'wayline-radio-api',database:'connected',streaming_engine:icecast,streaming_ready:icecast==='connected'\}\)/);
});

test('API startup depends on PostgreSQL but not on the optional streaming engine', () => {
  const apiService = compose.slice(compose.indexOf('  api:'), compose.indexOf('  broadcaster:'));
  const dependencies = apiService.slice(apiService.indexOf('    depends_on:'), apiService.indexOf('    volumes:'));
  assert.match(dependencies, /db:\s*\n\s*condition: service_healthy/);
  assert.doesNotMatch(dependencies, /icecast:/);
});

test('health endpoint documentation distinguishes API readiness from streaming readiness', () => {
  assert.match(docs, /HTTP 200 when the database is ready/);
  assert.match(docs, /streaming_ready/);
});
