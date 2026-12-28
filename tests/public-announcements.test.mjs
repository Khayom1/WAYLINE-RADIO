import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const api = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const player = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
const playout = await readFile(new URL('../apps/web/js/announcement-playout.js', import.meta.url), 'utf8');

test('public announcements support an optional company slug filter', () => {
  assert.match(api, /companySlug=text\(url\.searchParams\.get\('company_slug'\),80\)/);
  assert.match(api, /AND \(\$2::text IS NULL OR c\.slug=\$2\)/);
  assert.match(api, /LIMIT \$1",\[limit,companySlug\|\|null\]\)/);
});

test('listener requests announcements for the selected station and filters local fallback data', () => {
  assert.match(player, /company_slug:\s*company\?\.slug/);
  assert.match(player, /company_slug='\+encodeURIComponent\(companySlug\)/);
  assert.match(player, /scopedAlias\(a\.company_id,a\.companyId\)===local\.id/);
  assert.match(player, /announcements\.filter\(exactFeedCompany\)/);
  const setStation = player.slice(player.indexOf('function setStation('), player.indexOf('function applyLang('));
  assert.match(setStation, /loadAnnouncements\(\)/);
});

test('clearing a missing station also clears its company announcements', () => {
  assert.match(player, /function clearStation\(\)\{[\s\S]*?renderCards\(\);loadAnnouncements\(\);\}/);
});

test('public announcements expose available TTS languages without leaking stored paths', () => {
  assert.match(api, /a\.audio_files/);
  assert.match(api, /audio_languages:\['tg','ru','en'\]/);
  assert.match(api, /publicAnnouncementAudioMatch&&isUuid/);
  assert.match(api, /resolveAnnouncementAudioFile\(result\.rows\[0\],language,TTS_OUTPUT_DIR\)/);
});

test('listener renders accessible, lazy audio controls only for the selected language', () => {
  assert.match(player, /audio controls preload="none"/);
  assert.match(player, /audioLanguages\.includes\(lang\)/);
  assert.match(player, /aria-label=.*listenAudio/);
});


test('public announcements expose publication and schedule timestamps for fresh listener delivery', () => {
  assert.match(api, /a\.priority,a\.expires_at,a\.audio_files,a\.created_at,a\.scheduled_at,a\.published_at,c\.name AS company_name/);
  assert.match(api, /a\.expires_at IS NULL OR a\.expires_at>NOW\(\)/);
  assert.match(api, /ORDER BY a\.priority DESC,COALESCE\(a\.scheduled_at,a\.published_at,a\.created_at\) ASC/);
  assert.match(api, /published_at=CASE WHEN \$17 IN \('approved','scheduled','published'\) THEN NOW\(\) ELSE NULL END/);
  assert.match(api, /UPDATE announcements SET status=\$1/);
  assert.match(player, /selectAnnouncementCandidates\(announcements/);
  assert.match(playout, /return bPriority - aPriority/);
  assert.match(player, /announcementSessionStartedAt/);
  assert.match(player, /announcementQueuedIds/);
  assert.match(player, /announcementAutoPlay/);
  assert.match(player, /announcementAudio/);
});
