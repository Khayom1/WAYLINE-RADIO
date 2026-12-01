import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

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
