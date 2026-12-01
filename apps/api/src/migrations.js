import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const MIGRATION_LOCK = 718240601;

export async function migrateDatabase(pool, rootDirectory) {
  const client = await pool.connect();
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
    locked = true;
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, checksum TEXT, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
    await client.query('ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT');
    const directory = resolve(rootDirectory, 'database/migrations');
    const files = (await readdir(directory))
      .filter(name => /^\d{3,}_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();

    // Older releases stored only the numeric prefix. Consume that legacy marker
    // for the first filename in each prefix while new entries use full filenames.
    const legacyPrefixes = new Set();
    for (const file of files) {
      const legacyVersion = file.split('_', 1)[0];
      const sql = await readFile(join(directory, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const exact = await client.query('SELECT checksum FROM schema_migrations WHERE version=$1', [file]);
      if (exact.rowCount) {
        const previous = exact.rows?.[0]?.checksum;
        if (previous && previous !== checksum) {
          throw new Error('Applied migration ' + file + ' has changed; add a new migration instead of editing an applied file.');
        }
        if (!previous) await client.query('UPDATE schema_migrations SET checksum=$1 WHERE version=$2 AND checksum IS NULL', [checksum, file]);
        legacyPrefixes.add(legacyVersion);
        continue;
      }

      if (!legacyPrefixes.has(legacyVersion)) {
        legacyPrefixes.add(legacyVersion);
        const legacy = await client.query('SELECT checksum FROM schema_migrations WHERE version=$1', [legacyVersion]);
        if (legacy.rowCount) {
          const previous = legacy.rows?.[0]?.checksum;
          if (previous && previous !== checksum) {
            throw new Error('Legacy migration marker ' + legacyVersion + ' does not match ' + file + '; verify migration history before upgrading.');
          }
          if (!previous) await client.query('UPDATE schema_migrations SET checksum=$1 WHERE version=$2 AND checksum IS NULL', [checksum, legacyVersion]);
          continue;
        }
      }

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(version,checksum) VALUES($1,$2)', [file, checksum]);
        await client.query('COMMIT');
        console.log('Applied database migration', file);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => {});
    client.release();
  }
}
