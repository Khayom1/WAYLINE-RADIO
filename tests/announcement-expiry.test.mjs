import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { announcementExpiryAllows } from '../apps/web/js/announcement-playout.js';

const api = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const worker = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
const player = await readFile(new URL('../apps/web/js/announcement-playout.js', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../database/migrations/013_announcement_expiry.sql', import.meta.url), 'utf8');

test('announcement expiry is persisted with a database constraint and lookup index', () => {
  assert.match(migration, /ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ/);
  assert.match(migration, /expires_at IS NULL OR scheduled_at IS NULL OR expires_at > scheduled_at/);
  assert.match(migration, /idx_announcements_expiry_due/);
});

test('create and update validate expiry after now and scheduled publication', () => {
  assert.match(api, /expiresAt=d\.expires_at\|\|null/);
  assert.match(api, /expires_at must be an ISO-8601 timestamp with timezone/);
  assert.match(api, /expires_at=CASE WHEN \$15 THEN \$16::timestamptz ELSE expires_at END/);
  assert.match(api, /expires_at must be later than the current time and scheduled publication time/);
});

test('expired announcements are withheld from feed, audio and TTS generation', () => {
  assert.equal((api.match(/a\.expires_at IS NULL OR a\.expires_at>NOW\(\)/g)||[]).length, 2);
  assert.match(worker, /a\.expires_at IS NULL OR a\.expires_at>NOW\(\)/);
});

test('listener and admin respect expiry and expose a clearable expiry control', () => {
  assert.match(player, /!announcementExpiryAllows\(item, current\)/);
  const deadline=Date.parse('2030-01-01T00:00:00Z');
  assert.equal(announcementExpiryAllows({expires_at:new Date(deadline).toISOString()},deadline-1),true);
  assert.equal(announcementExpiryAllows({expires_at:new Date(deadline).toISOString()},deadline),false);
  assert.match(dashboard, /data-action="set-announcement-expiry"/);
  assert.match(dashboard, /async function setAnnouncementExpiry\(id\)/);
  assert.match(dashboard, /expiryPrompt/);
});
