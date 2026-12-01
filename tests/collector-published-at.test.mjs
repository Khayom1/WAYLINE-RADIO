import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const collector = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');

test('collector persists normalized feed publication timestamps with each new information item', () => {
  assert.match(collector, /source_url,published_at\) VALUES\(\$1,\$2,\$3,\$4,\$5,\$6,\$7,\$8::timestamptz\)/);
  assert.match(collector, /item\.published_at/);
  assert.match(collector, /ON CONFLICT\(source_id,external_id\) DO NOTHING/);
});
