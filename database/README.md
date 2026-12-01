# Database migrations

WAYLINE RADIO uses ordered SQL migrations in `database/migrations/`. Files are applied in lexicographic filename order by the API migration runner and recorded in the `schema_migrations` table.

## Adding a migration

1. Choose the next zero-padded numeric prefix (for example, `007_feature_name.sql`).
2. Make the migration safe to apply once and compatible with the current schema. Prefer `IF NOT EXISTS` only where it preserves the intended constraint/index definition; do not silently mask incompatible existing objects.
3. Keep data backfills bounded and make them restart-safe. Avoid destructive column/table drops without a documented rollout and backup plan.
4. Add a focused test under `tests/migrations.test.mjs` or a feature-specific test that verifies the migration's schema effect and idempotency assumptions.
5. Update `docs/API.md` or `docs/ARCHITECTURE.md` when the data model changes affect operator or contributor behavior.

## Runtime guarantees

- The migration runner takes a PostgreSQL advisory lock so multiple API replicas do not apply the same migration concurrently.
- The runner stores a SHA-256 checksum for each migration. It backfills legacy rows once, then refuses startup if an already-checksummed migration file changes; add a new migration instead of editing an applied one.
- Each migration is executed transactionally and recorded only after successful application.
- Set `AUTO_MIGRATE=false` only when migrations are applied by a separate controlled release step.
- Back up PostgreSQL before production schema changes and test restoring the backup, not only creating it.

## Validation

Run `npm run check` and `npm test`. The Docker CI job starts PostgreSQL and exercises the integrated API/broadcast stack with synthetic audio; it does not replace production backup/restore testing.
