import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('information updates compare the selected row version before saving', () => {
  assert.match(server, /SELECT \*,xmin::text AS row_version FROM information_items WHERE id=\$1 AND company_id=\$2/);
  assert.match(server, /WHERE id=\$8 AND company_id=\$9 AND xmin::text=\$10 RETURNING \*/);
  assert.match(server, /Information item changed while this update was being saved/);
});

test('announcement updates reject stale edits instead of overwriting newer content', () => {
  assert.match(server, /SELECT \*,xmin::text AS row_version FROM announcements WHERE id=\$1 AND company_id=\$2/);
  assert.match(server, /WHERE id=\$11 AND company_id=\$12 AND xmin::text=\$13 RETURNING \*/);
  assert.match(server, /Announcement changed while this update was being saved/);
});
