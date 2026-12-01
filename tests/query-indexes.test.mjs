import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../database/migrations/003_query_indexes.sql', import.meta.url), 'utf8');

test('query indexes cover company-scoped catalog and editorial list ordering', () => {
  for (const name of [
    'idx_tracks_company_active_created',
    'idx_sources_company_created',
    'idx_information_items_company_created',
    'idx_announcements_company_created'
  ]) assert.match(migration, new RegExp('CREATE INDEX IF NOT EXISTS ' + name));
});

test('partial queue indexes cover enabled sources and approved TTS work', () => {
  for (const name of [
    'idx_sources_enabled_created',
    'idx_information_items_approved_created',
    'idx_announcements_approved_created'
  ]) assert.match(migration, new RegExp('CREATE INDEX IF NOT EXISTS ' + name));
  assert.match(migration, /WHERE is_enabled = true/);
  assert.match(migration, /WHERE status = 'approved'/);
});

test('public announcement ordering has an index matching its scheduled fallback expression', () => {
  assert.match(migration, /idx_announcements_public_schedule/);
  assert.match(migration, /COALESCE\(scheduled_at, created_at\)/);
  assert.match(migration, /'approved', 'scheduled', 'published'/);
});
