import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../database/migrations/005_listener_analytics.sql', import.meta.url), 'utf8');

test('successful public stream sessions are recorded and closed when the response ends', () => {
  assert.match(server, /INSERT INTO station_listen_sessions\(station_id\) VALUES\(\$1\) RETURNING id/);
  assert.match(server, /UPDATE station_listen_sessions SET ended_at=NOW\(\) WHERE id=\$1 AND ended_at IS NULL/);
  assert.match(server, /res\.once\('close',finalizeListener\)/);
  assert.match(server, /res\.once\('finish',finalizeListener\)/);
});

test('listener session records are station-scoped and indexed by start time', () => {
  assert.match(migration, /station_id UUID NOT NULL REFERENCES stations\(id\) ON DELETE CASCADE/);
  assert.match(migration, /started_at TIMESTAMPTZ NOT NULL DEFAULT NOW\(\)/);
  assert.match(migration, /ended_at TIMESTAMPTZ/);
  assert.match(migration, /idx_station_listen_sessions_station_started/);
});

test('listener retention cleanup has a start-time index for bounded deletion scans', async () => {
  const { readFile } = await import('node:fs/promises');
  const migration = await readFile(new URL('../database/migrations/006_listener_retention_index.sql', import.meta.url), 'utf8');
  assert.match(migration, /idx_station_listen_sessions_started/);
  assert.match(migration, /ON station_listen_sessions\(started_at\)/);
});


test('listener retention deletes only completed sessions and retains history from the end time', async () => {
  const collector = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
  const retention = await readFile(new URL('../database/migrations/007_listener_completed_retention.sql', import.meta.url), 'utf8');
  assert.match(collector, /DELETE FROM station_listen_sessions WHERE ended_at IS NOT NULL AND ended_at < NOW\(\)-\(\$1::int\*INTERVAL '1 day'\)/);
  assert.match(retention, /ON\s+station_listen_sessions\(ended_at\)\s+WHERE ended_at IS NOT NULL/);
});
