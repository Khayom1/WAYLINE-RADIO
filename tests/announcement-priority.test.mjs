import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const api = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../database/migrations/012_announcement_priority.sql', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const collector = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');

test('announcement priority is bounded in PostgreSQL and validated on create and update', () => {
  assert.match(migration, /priority SMALLINT NOT NULL DEFAULT 0/);
  assert.match(migration, /CHECK \(priority BETWEEN 0 AND 5\)/);
  assert.match(api, /priority=d\.priority===undefined\?0:Number\(d\.priority\)/);
  assert.match(api, /requestedPriority=d\.priority===undefined\?Number\(old\.rows\[0\]\.priority\|\|0\):Number\(d\.priority\)/);
  assert.match(api, /priority must be an integer from 0 to 5/);
});

test('priority changes preserve existing TTS files and retry state', () => {
  assert.match(api, /rebuildTts=hasTranslations/);
  assert.match(api, /audio_files=CASE WHEN \$15 THEN '\{\}'::jsonb ELSE audio_files END/);
  assert.match(api, /announcement\.priority_updated/);
});

test('admin exposes a company-scoped priority control and TTS worker prioritizes urgent announcements', () => {
  assert.match(dashboard, /data-action="set-announcement-priority"/);
  assert.match(dashboard, /async function setAnnouncementPriority\(id\)/);
  assert.match(collector, /ORDER BY a\.priority DESC,COALESCE\(a\.tts_retry_at,a\.created_at\)/);
});
