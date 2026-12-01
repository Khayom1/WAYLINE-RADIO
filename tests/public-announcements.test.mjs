import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const api = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const player = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('public announcements support an optional company slug filter', () => {
  assert.match(api, /companySlug=text\(url\.searchParams\.get\('company_slug'\),80\)/);
  assert.match(api, /AND \(\$2::text IS NULL OR c\.slug=\$2\)/);
  assert.match(api, /LIMIT \$1",\[limit,companySlug\|\|null\]\)/);
});

test('listener requests announcements for the selected station and filters local fallback data', () => {
  assert.match(player, /company_slug:\s*company\?\.slug/);
  assert.match(player, /company_slug='\+encodeURIComponent\(companySlug\)/);
  assert.match(player, /companyIds\.includes\(a\.companyId\|\|a\.company_id\)/);
  const setStation = player.slice(player.indexOf('function setStation('), player.indexOf('function applyLang('));
  assert.match(setStation, /loadAnnouncements\(\)/);
});

test('clearing a missing station also clears its company announcements', () => {
  const clearStation = player.slice(player.indexOf('function clearStation('), player.indexOf('function updatePlayerState('));
  assert.match(clearStation, /loadAnnouncements\(\)/);
});
