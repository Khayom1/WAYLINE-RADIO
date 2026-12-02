import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('announcement content edits are restricted to draft or cancelled records', () => {
  assert.match(server, /Only draft or cancelled announcements can be edited/);
  assert.match(server, /hasTranslations&&!\['draft','cancelled'\]\.includes\(old\.rows\[0\]\.status\)/);
  assert.match(server, /rebuildTts=hasTranslations/);
  assert.match(server, /audio_files=CASE WHEN \$15 THEN '\{\}'::jsonb ELSE audio_files END/);
  assert.doesNotMatch(server, /audio_files=CASE WHEN \$8 OR \$1 IN \('approved','scheduled'\)/);
});

test('announcement translations are updated through the company-scoped PATCH route', () => {
  assert.match(server, /title_tg=COALESCE\(\$2,title_tg\),body_tg=COALESCE\(\$3,body_tg\)/);
  assert.match(server, /priority=\$14/);
  assert.match(server, /expires_at=CASE WHEN \$16 THEN \$17::timestamptz ELSE expires_at END/);
  assert.match(server, /expires_at must be later than the current time and scheduled publication time/);
  assert.match(server, /WHERE id=\$11 AND company_id=\$12 AND xmin::text=\$13 RETURNING \*/);
  assert.match(server, /rebuildTts=hasTranslations\|\|\(!\['approved','scheduled'\]\.includes\(old\.rows\[0\]\.status\)&&\['approved','scheduled'\]\.includes\(d\.status\)\)/);
  assert.match(server, /audio_files=CASE WHEN \$15 THEN '\{\}'::jsonb ELSE audio_files END/);
});

test('the administration panel exposes editing only for draft and cancelled announcements', () => {
  assert.match(dashboard, /\['draft','cancelled'\]\.includes\(a\.status\)\?/);
  assert.match(dashboard, /data-action="edit-announcement"/);
  assert.match(dashboard, /async function editAnnouncement\(id\)/);
  assert.match(dashboard, /if\(a==='edit-announcement'\)return editAnnouncement\(id\)/);
});

test('announcement approval uses a distinct text parameter for publication timestamp state', async () => {
  const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
  assert.match(server, /published_at=CASE WHEN \$18 IN \('approved','scheduled','published'\)/);
  assert.match(server, /requestedPriority,rebuildTts,d\.expires_at!==undefined,finalExpiry,d\.status\]\)/);
  assert.doesNotMatch(server, /published_at=CASE WHEN \$1 IN/);
});
