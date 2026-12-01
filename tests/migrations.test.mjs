import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrateDatabase } from '../apps/api/src/migrations.js';

function fakePool({ failOn, initiallyApplied = [] } = {}) {
  const applied = new Set(initiallyApplied);
  const checksums = new Map();
  const executed = [];
  const calls = [];
  const client = {
    async query(sql, params = []) {
      const value = String(sql).trim();
      calls.push(value);
      if (value.startsWith('SELECT pg_advisory_lock')) return { rowCount: 1, rows: [] };
      if (value.startsWith('SELECT pg_advisory_unlock')) return { rowCount: 1, rows: [] };
      if (value.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations')) return { rowCount: 0, rows: [] };
      if (value.startsWith('ALTER TABLE schema_migrations')) return { rowCount: 0, rows: [] };
      if (value.startsWith('SELECT checksum FROM schema_migrations')) {
        return { rowCount: applied.has(params[0]) ? 1 : 0, rows: applied.has(params[0]) ? [{ checksum: checksums.get(params[0]) || null }] : [] };
      }
      if (value.startsWith('UPDATE schema_migrations SET checksum')) {
        if (applied.has(params[1])) checksums.set(params[1], params[0]);
        return { rowCount: 1, rows: [] };
      }
      if (value === 'BEGIN' || value === 'COMMIT' || value === 'ROLLBACK') return { rowCount: 0, rows: [] };
      if (value.startsWith('INSERT INTO schema_migrations')) {
        applied.add(params[0]);
        checksums.set(params[0], params[1]);
        return { rowCount: 1, rows: [] };
      }
      if (failOn && value.includes(failOn)) throw new Error('synthetic migration failure');
      executed.push(value);
      return { rowCount: 0, rows: [] };
    },
    release() { calls.push('RELEASE'); }
  };
  return { connect: async () => client, applied, checksums, executed, calls };
}

test('migrations run once in filename order under an advisory lock and store checksums', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-migrations-'));
  try {
    const dir = join(root, 'database', 'migrations');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, '002_second.sql'), 'SELECT second_migration;');
    await writeFile(join(dir, '001_first.sql'), 'SELECT first_migration;');
    await writeFile(join(dir, 'notes.txt'), 'not a migration');
    const pool = fakePool();
    await migrateDatabase(pool, root);
    await migrateDatabase(pool, root);
    assert.deepEqual(pool.executed, ['SELECT first_migration;', 'SELECT second_migration;']);
    assert.deepEqual([...pool.applied], ['001_first.sql', '002_second.sql']);
    assert.equal(pool.checksums.size, 2);
    for (const checksum of pool.checksums.values()) assert.match(checksum, /^[a-f0-9]{64}$/);
    assert.equal(pool.calls.filter(x => x.startsWith('SELECT pg_advisory_lock')).length, 2);
    assert.equal(pool.calls.filter(x => x.startsWith('SELECT pg_advisory_unlock')).length, 2);
    assert.equal(pool.calls.filter(x => x === 'RELEASE').length, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('different migrations may share a numeric prefix without being skipped', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-migrations-'));
  try {
    const dir = join(root, 'database', 'migrations');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, '003_alpha.sql'), 'SELECT alpha_migration;');
    await writeFile(join(dir, '003_beta.sql'), 'SELECT beta_migration;');
    const pool = fakePool();
    await migrateDatabase(pool, root);
    assert.deepEqual(pool.executed, ['SELECT alpha_migration;', 'SELECT beta_migration;']);
    assert.deepEqual([...pool.applied], ['003_alpha.sql', '003_beta.sql']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('legacy numeric migration markers skip only the original first file and gain a checksum', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-migrations-'));
  try {
    const dir = join(root, 'database', 'migrations');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, '004_alpha.sql'), 'SELECT alpha_migration;');
    await writeFile(join(dir, '004_beta.sql'), 'SELECT beta_migration;');
    const pool = fakePool({ initiallyApplied: ['004'] });
    await migrateDatabase(pool, root);
    assert.deepEqual(pool.executed, ['SELECT beta_migration;']);
    assert.deepEqual([...pool.applied], ['004', '004_beta.sql']);
    assert.match(pool.checksums.get('004'), /^[a-f0-9]{64}$/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('editing an applied migration is rejected before any SQL from that file runs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-migrations-'));
  try {
    const dir = join(root, 'database', 'migrations');
    await mkdir(dir, { recursive: true });
    const file = join(dir, '001_first.sql');
    await writeFile(file, 'SELECT first_migration;');
    const pool = fakePool();
    await migrateDatabase(pool, root);
    await writeFile(file, 'SELECT changed_migration;');
    await assert.rejects(migrateDatabase(pool, root), error => error.message.includes('Applied migration 001_first.sql has changed'));
    assert.deepEqual(pool.executed, ['SELECT first_migration;']);
    assert.equal(pool.calls.filter(x => x.startsWith('SELECT pg_advisory_unlock')).length, 2);
    assert.equal(pool.calls.filter(x => x === 'RELEASE').length, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a failed migration rolls back and releases its advisory lock', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wayline-migrations-'));
  try {
    const dir = join(root, 'database', 'migrations');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, '001_broken.sql'), 'SELECT BROKEN_MIGRATION;');
    const pool = fakePool({ failOn: 'BROKEN_MIGRATION' });
    await assert.rejects(migrateDatabase(pool, root), /synthetic migration failure/);
    assert.ok(pool.calls.includes('ROLLBACK'));
    assert.ok(pool.calls.some(x => x.startsWith('SELECT pg_advisory_unlock')));
    assert.ok(pool.calls.includes('RELEASE'));
    assert.equal(pool.applied.size, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
