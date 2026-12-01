import test from 'node:test';
import assert from 'node:assert/strict';
import { withLockedRow } from '../apps/worker/src/tts-row-lock.js';

function mockPool({ rowCount = 1 } = {}) {
  const calls = [];
  const client = {
    async query(sql, parameters) {
      calls.push({ sql, parameters });
      if (sql.startsWith('SELECT')) return { rowCount, rows: rowCount ? [{ id: 'row-1' }] : [] };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  return { calls, connect: async () => client };
}

test('locked TTS rows commit after the operation and release their client', async () => {
  const pool = mockPool();
  let processed;
  const result = await withLockedRow(pool, 'SELECT * FROM items WHERE id=$1 FOR UPDATE SKIP LOCKED', ['row-1'], async (client, row) => {
    processed = row.id;
    await client.query('UPDATE items SET done=true WHERE id=$1', [row.id]);
    return 'saved';
  });
  assert.deepEqual(result, { locked: true, value: 'saved' });
  assert.equal(processed, 'row-1');
  assert.deepEqual(pool.calls.map(call => call.sql), [
    'BEGIN',
    'SELECT * FROM items WHERE id=$1 FOR UPDATE SKIP LOCKED',
    'UPDATE items SET done=true WHERE id=$1',
    'COMMIT',
    'RELEASE'
  ]);
});

test('a row locked by another worker is skipped without running the operation', async () => {
  const pool = mockPool({ rowCount: 0 });
  let called = false;
  const result = await withLockedRow(pool, 'SELECT * FROM items FOR UPDATE SKIP LOCKED', [], async () => { called = true; });
  assert.deepEqual(result, { locked: false });
  assert.equal(called, false);
  assert.deepEqual(pool.calls.map(call => call.sql), ['BEGIN', 'SELECT * FROM items FOR UPDATE SKIP LOCKED', 'ROLLBACK', 'RELEASE']);
});

test('a failed TTS operation rolls back and releases the locked row', async () => {
  const pool = mockPool();
  await assert.rejects(
    withLockedRow(pool, 'SELECT * FROM items FOR UPDATE SKIP LOCKED', [], async () => { throw new Error('provider failed'); }),
    /provider failed/
  );
  assert.equal(pool.calls.at(-2).sql, 'ROLLBACK');
  assert.equal(pool.calls.at(-1).sql, 'RELEASE');
});

test('collector claims TTS rows with SKIP LOCKED before calling the provider', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
  assert.match(source, /FOR UPDATE OF i SKIP LOCKED/);
  assert.match(source, /FOR UPDATE OF a SKIP LOCKED/);
  assert.match(source, /withLockedRow\(pool/);
});

test('collector serializes feed retrieval across replicas with a row-level skip lock', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
  assert.match(source, /SELECT \* FROM information_sources WHERE id=\$1 AND is_enabled=true FOR UPDATE SKIP LOCKED/);
  assert.match(source, /const sources = await pool\.query\('SELECT id FROM information_sources/);
  assert.match(source, /withLockedRow\(/);
});

test('collector prunes only completed listener sessions at most once per day with bounded retention', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
  assert.match(source, /LISTENER_SESSION_RETENTION_DAYS\|\|90/);
  assert.match(source, /Math\.min\(3650,Math\.max\(1,Math\.floor\(listenerRetentionRaw\)\)\)/);
  assert.match(source, /DELETE FROM station_listen_sessions WHERE ended_at IS NOT NULL AND ended_at < NOW\(\)-\(\$1::int\*INTERVAL '1 day'\)/);
  assert.match(source, /now-lastListenerRetentionAt>=24\*60\*60\*1000/);\n  assert.match(source, /now-lastListenerStaleCleanupAt>=5\*60\*1000/);
});
