import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const collector = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
const ttsClaim = await readFile(new URL('../apps/worker/src/tts-claim.js', import.meta.url), 'utf8');
const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../database/migrations/004_tts_retry_backoff.sql', import.meta.url), 'utf8');

test('collector retries failed information and due announcements with persistent backoff', () => {
  assert.match(collector, /i\.tts_retry_at IS NULL OR i\.tts_retry_at<=NOW\(\)/);
  assert.match(collector, /a\.status IN \('approved','scheduled'\)/);
  assert.match(collector, /a\.audio_files='\{\}'::jsonb/);
  assert.match(collector, /claimTtsRecord\(pool, kind/);
  assert.match(collector, /failTtsRecord\(pool, kind/);
  assert.match(ttsClaim, /tts_attempts=tts_attempts\+1,tts_retry_at=\$1,tts_last_error=\$2/);
  assert.match(ttsClaim, /tts_claim_token=NULL,tts_claimed_at=NULL/);
  assert.match(collector, /mapWithConcurrency\(queue, ttsConcurrency, processTtsCandidate\)/);
  assert.match(collector, /queue\.push\(\{ kind: 'info', id: information\.rows\[index\]\.id \}\)/);
  assert.match(collector, /queue\.push\(\{ kind: 'announcement', id: announcements\.rows\[index\]\.id \}\)/);
});

test('admin reapproval and draft content edits clear stale audio and retry state', () => {
  assert.match(server, /rebuildTts=hasTranslations\|\|\(!\['approved','scheduled'\]\.includes\(old\.rows\[0\]\.status\)&&\['approved','scheduled'\]\.includes\(d\.status\)\)/);
  assert.match(server, /audio_files=CASE WHEN \$15 THEN '\{\}'::jsonb ELSE audio_files END/);
  assert.match(server, /tts_retry_at=CASE WHEN \$15 THEN NULL ELSE tts_retry_at END/);
  assert.match(server, /tts_attempts=CASE WHEN \$15 THEN 0 ELSE tts_attempts END/);
  assert.doesNotMatch(server, /audio_files=CASE WHEN \$8 OR \$1 IN \('approved','scheduled'\)/);
});

test('database migration persists retry counters, timestamps, errors and lookup indexes', () => {
  assert.match(migration, /ADD COLUMN IF NOT EXISTS tts_attempts INTEGER NOT NULL DEFAULT 0/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS tts_retry_at TIMESTAMPTZ/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS tts_last_error TEXT/);
  assert.match(migration, /idx_information_items_tts_retry/);
  assert.match(migration, /idx_announcements_tts_retry/);
});


test('future scheduled announcements are synthesized before their publication time', () => {
  const queryStart = collector.indexOf('const [information, announcements] = await Promise.all([');
  const queryEnd = collector.indexOf('const queue = [];', queryStart);
  assert.notEqual(queryStart, -1);
  assert.notEqual(queryEnd, -1);
  const query = collector.slice(queryStart, queryEnd);
  assert.match(query, /a\.status IN \('approved','scheduled'\)/);
  assert.match(query, /a\.audio_files='\{\}'::jsonb/);
  assert.match(query, /a\.expires_at IS NULL OR a\.expires_at>NOW\(\)/);
  assert.doesNotMatch(query, /a\.scheduled_at IS NULL OR a\.scheduled_at<=NOW\(\)/);
});
