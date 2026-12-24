import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/API.md', import.meta.url), 'utf8');
const html = await readFile(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('listener analytics are company-scoped and bound to a 1–30 day window', () => {
  assert.match(server, /path==='\/api\/v1\/admin\/analytics'/);
  assert.match(server, /Math\.min\(30,Math\.max\(1,Math\.floor\(requestedDays\)\)\)/);
  assert.match(server, /WHERE s\.company_id=\$1 GROUP BY s\.id/);
  assert.match(server, /WITH active_sessions AS \(SELECT station_id,COUNT\(\*\)::int AS active_listeners FROM station_listen_sessions WHERE ended_at IS NULL AND last_seen_at>=NOW\(\)-INTERVAL '15 minutes' GROUP BY station_id\)/);
  assert.match(server, /LEFT JOIN active_sessions ON active_sessions\.station_id=s\.id/);
  assert.match(server, /active_listeners:Math\.max\(Number\(station\.active_listeners\|\|0\),activeListeners\.count\(station\.id\)\)/);
});

test('analytics expose completed sessions, listening duration and recent sessions', () => {
  assert.match(server, /COUNT\(ls\.id\)::int AS sessions/);
  assert.match(server, /SUM\(EXTRACT\(EPOCH FROM \(ls\.ended_at-ls\.started_at\)\)\)/);
  assert.match(server, /sessions_24h/);
  assert.match(docs, /GET \/admin\/analytics\?days=7/);
});

test('analytics API returns average completed session duration per station', () => {
  assert.match(server, /average_session_seconds/);
  assert.match(server, /AVG\(EXTRACT\(EPOCH FROM \(ls\.ended_at-ls\.started_at\)\)\)/);
  assert.match(html, /data-i18n="averageSession"/);
  assert.match(dashboard, /average_session_seconds/);
});

test('analytics API returns UTC daily session aggregates scoped to the selected company', () => {
  assert.match(server, /TO_CHAR\(d\.day,'YYYY-MM-DD'\) AS day/);
  assert.match(server, /GROUP BY s\.id,s\.name,d\.day/);
  assert.match(server, /daily:daily\.rows/);
});

test('daily analytics includes zero-activity days for every station in the requested window', () => {
  assert.match(server, /WITH date_range AS \(SELECT generate_series/);
  assert.match(server, /CROSS JOIN date_range d LEFT JOIN station_listen_sessions/);
  assert.match(server, /COUNT\(ls\.id\)::int AS sessions/);
  assert.match(server, /COALESCE\(SUM\(EXTRACT\(EPOCH FROM \(ls\.ended_at-ls\.started_at\)\)\),0\)/);
});

test('summary and daily distinguish forwarding-started from historical connection rows', () => {
  assert.equal((server.match(/measurement_kind='payload_forwarded'\)\:\:int AS payload_sessions/g)||[]).length,2);
  assert.equal((server.match(/measurement_kind='legacy_connection'\)\:\:int AS legacy_connection_sessions/g)||[]).length,2);
  assert.match(docs,/payload_sessions/);
  assert.match(docs,/legacy_connection_sessions/);
});
