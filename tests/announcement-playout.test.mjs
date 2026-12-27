import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { announcementExpiryAllows, announcementRetryDelayMs, selectAnnouncementCandidates } from '../apps/web/js/announcement-playout.js';

const start = Date.parse('2026-12-02T06:00:00Z');
const now = Date.parse('2026-12-02T06:10:00Z');
const languages = ['tg', 'ru', 'en'];
const item = (id, at, extra = {}) => ({ id, created_at: new Date(at).toISOString(), audio_languages: languages, ...extra });

test('announcement candidates are language-filtered, fresh and ordered oldest first', () => {
  const result = selectAnnouncementCandidates([
    item('later', '2026-12-02T06:08:00Z'),
    item('old', '2026-12-02T05:59:00Z'),
    item('first', '2026-12-02T06:01:00Z'),
    item('wrong-language', '2026-12-02T06:02:00Z', { audio_languages: ['ru'] }),
    item('future', '2026-12-02T06:11:00Z')
  ], { language: 'tg', sessionStartedAt: start, now });
  assert.deepEqual(result.map(value => value.id), ['first', 'later']);
});

test('scheduled time takes precedence over publication and creation timestamps', () => {
  const result = selectAnnouncementCandidates([
    item('scheduled', '2026-12-02T05:00:00Z', { published_at: '2026-12-02T05:30:00Z', scheduled_at: '2026-12-02T06:05:00Z' }),
    item('not-yet-due', '2026-12-02T05:00:00Z', { scheduled_at: '2026-12-02T06:11:00Z' })
  ], { language: 'en', sessionStartedAt: start, now });
  assert.deepEqual(result.map(value => value.id), ['scheduled']);
});

test('small browser/database clock skew does not drop a just-published announcement', () => {
  const result = selectAnnouncementCandidates([
    item('just-published', '2026-12-02T05:59:57Z')
  ], { language: 'tg', sessionStartedAt: start, now });
  assert.deepEqual(result.map(value => value.id), ['just-published']);
});

test('played and queued IDs are excluded and the queue remains bounded', () => {
  const values = Array.from({ length: 35 }, (_, index) => item('id-' + index, new Date(start + index * 1000).toISOString()));
  const result = selectAnnouncementCandidates(values, { language: 'ru', sessionStartedAt: start, now, seenIds: new Set(['id-0']), limit: 50 });
  assert.equal(result.length, 30);
  assert.ok(!result.some(value => value.id === 'id-0'));
});

test('invalid language, timestamps and input collections fail closed', () => {
  assert.deepEqual(selectAnnouncementCandidates(null, { language: 'tg', sessionStartedAt: start }), []);
  assert.deepEqual(selectAnnouncementCandidates([], { language: 'fr', sessionStartedAt: start }), []);
  assert.deepEqual(selectAnnouncementCandidates([item('x', '2026-12-02T06:01:00Z')], { language: 'tg', sessionStartedAt: 'invalid' }), []);
});

test('retry delay is progressive and bounded', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 99].map(announcementRetryDelayMs), [5000, 15000, 30000, 60000, 120000, 120000]);
});

test('listener integrates the queue, optional auto-play control, music ducking and PWA module precache', async () => {
  const player = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../apps/web/index.html', import.meta.url), 'utf8');
  const worker = await readFile(new URL('../apps/web/sw.js', import.meta.url), 'utf8');
  const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(player, /selectAnnouncementCandidates\(announcements/);
  assert.match(player, /const target=Math\.min\(before,0\.22\)/);
  assert.match(player, /if\(before!==target\)music\.volume=target/);
  assert.match(player, /return music\.volume===target/);
  assert.match(player, /if\(!duckMusicVolume\(music\)\)\{blockAnnouncementMix\(\);return;\}/);
  assert.match(player, /announcementPlayedIds/);
  assert.match(player, /announcementRetryDelayMs/);
  assert.match(html, /id="announcementAutoPlay"/);
  assert.match(html, /id="announcementAudio"/);
  assert.match(html, /type="module" src="js\/player\.js"/);
  assert.match(worker, /wayline-radio-shell-v4/);
  assert.match(worker, /\/js\/announcement-playout\.js/);
  assert.match(packageJson.scripts.check, /node --check apps\/web\/js\/announcement-playout\.js/);
});

test('announcement publication migration and API expose reliable publication timestamps', async () => {
  const migration = await readFile(new URL('../database/migrations/009_announcement_publication.sql', import.meta.url), 'utf8');
  const api = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
  assert.match(migration, /ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ/);
  assert.match(migration, /COALESCE\(scheduled_at, created_at\)/);
  assert.match(migration, /idx_announcements_public_feed/);
  assert.match(api, /a\.scheduled_at,a\.published_at,c\.name AS company_name/);
  assert.match(api, /published_at=CASE WHEN \$17 IN \('approved','scheduled','published'\) THEN NOW\(\) ELSE NULL END/);
  assert.match(api, /ORDER BY a\.priority DESC,COALESCE\(a\.scheduled_at,a\.published_at,a\.created_at\) ASC/);
});

test('higher-priority announcements play before lower-priority items while preserving age order within a priority', () => {
  const result = selectAnnouncementCandidates([
    item('normal-old', '2026-12-02T06:01:00Z', { priority: 0 }),
    item('urgent-later', '2026-12-02T06:08:00Z', { priority: 5 }),
    item('urgent-first', '2026-12-02T06:02:00Z', { priority: 5 }),
    item('important', '2026-12-02T06:04:00Z', { priority: 3 })
  ], { language: 'tg', sessionStartedAt: start, now });
  assert.deepEqual(result.map(value => value.id), ['urgent-first', 'urgent-later', 'important', 'normal-old']);
});

test('expired or malformed-expiry announcements are never queued for listeners', () => {
  const result = selectAnnouncementCandidates([
    item('no-expiry', '2026-12-02T06:01:00Z'),
    item('future-expiry', '2026-12-02T06:02:00Z', { expires_at: '2026-12-02T06:20:00Z' }),
    item('expired', '2026-12-02T06:03:00Z', { expires_at: '2026-12-02T06:09:00Z' }),
    item('invalid-expiry', '2026-12-02T06:04:00Z', { expires_at: 'not-a-date' })
  ], { language: 'tg', sessionStartedAt: start, now });
  assert.deepEqual(result.map(value => value.id), ['no-expiry', 'future-expiry']);
});

test('a repeated ID cannot fill the bounded queue or replace its highest-ranked eligible occurrence', () => {
  const seenIds = new Set(['seen']);
  const result = selectAnnouncementCandidates([
    item('same','2026-12-02T06:01:00Z',{priority:1}),
    item('same','2026-12-02T06:02:00Z',{priority:5}),
    item('next','2026-12-02T06:03:00Z'),
    item('seen','2026-12-02T06:04:00Z',{priority:5}),
  ], {language:'en',sessionStartedAt:start,now,limit:2,seenIds});
  assert.deepEqual(result.map(value=>[value.id,value.priority??0]),[['same',5],['next',0]]);
  assert.deepEqual([...seenIds],['seen']);
});

test('explicit expiry is half-open; malformed or normalized timestamps fail closed',()=>{
 for(const v of ['',0,false,{},'2026-02-31T00:00:00Z','2026-12-02','2026-12-02T06:11:00+00:00'])assert.equal(announcementExpiryAllows({expires_at:v},now),false);
 assert.equal(announcementExpiryAllows({expires_at:null},now),true);
 assert.equal(announcementExpiryAllows({},now),true);
 assert.equal(announcementExpiryAllows({expires_at:new Date(now).toISOString()},now),false);
 assert.equal(announcementExpiryAllows({expires_at:new Date(now+1).toISOString()},now),true);
});
