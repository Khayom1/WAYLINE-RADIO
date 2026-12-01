import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/API.md', import.meta.url), 'utf8');

test('information updates compare the selected row version before saving', () => {
  assert.match(server, /SELECT \*,xmin::text AS row_version FROM information_items WHERE id=\$1 AND company_id=\$2/);
  assert.match(server, /WHERE id=\$9 AND company_id=\$10 AND xmin::text=\$11 RETURNING \*/);
  assert.match(server, /Information item changed while this update was being saved/);
});

test('announcement updates reject stale edits instead of overwriting newer content', () => {
  assert.match(server, /SELECT \*,xmin::text AS row_version FROM announcements WHERE id=\$1 AND company_id=\$2/);
  assert.match(server, /WHERE id=\$11 AND company_id=\$12 AND xmin::text=\$13 RETURNING \*/);
  assert.match(server, /Announcement changed while this update was being saved/);
});

test('editing queued information clears stale TTS and returns it to approval for regeneration', () => {
  assert.match(server, /const translationsChanged=\['title_tg','body_tg','title_ru','body_ru','title_en','body_en'\]\.some/);
  assert.match(server, /const nextStatus=d\.status==='queued'&&translationsChanged\?'approved':d\.status/);
  assert.match(server, /const resetTts=d\.status==='approved'\|\|translationsChanged/);
  assert.match(server, /audio_files=CASE WHEN \$2 THEN '\{\}'::jsonb ELSE audio_files END/);
  assert.match(server, /if\(nextStatus==='approved'\)/);
});


test('information and announcement list responses expose versions and reject stale client edits', () => {
  assert.match(server, /SELECT i\\.\\*,i\\.xmin::text AS row_version,s\\.name AS source_name/);
  assert.ok(server.includes('SELECT *,xmin::text AS row_version FROM announcements WHERE company_id=$1'));
  assert.equal((server.match(/d\\.row_version!==undefined&&String\\(d\\.row_version\\)!==old\\.rows\\[0\\]\\.row_version/g)||[]).length, 2);
  assert.ok(dashboard.includes('row_version:item.row_version'));
  assert.match(docs, /information.*row_version.*HTTP 409/);
  assert.match(docs, /announcements.*row_version.*HTTP 409/);
});
