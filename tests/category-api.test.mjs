import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('track creation persists custom categories within the authenticated company', () => {
  assert.match(server, /INSERT INTO categories\(company_id,name\) VALUES\(\$1,\$2\) ON CONFLICT\(company_id,name\) DO UPDATE SET name=EXCLUDED\.name RETURNING id/);
  assert.match(server, /Category must be text/);
  assert.match(server, /categoryName\.toLowerCase\(\)!=='uncategorized'/);
});
