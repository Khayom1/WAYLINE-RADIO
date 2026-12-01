import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const compose = await readFile(new URL('../docker-compose.yml', import.meta.url), 'utf8');

test('API and worker containers drop Linux capabilities and disable privilege escalation', () => {
  const lines = compose.split('\n');
  for (const service of ['api', 'broadcaster', 'collector']) {
    const start = lines.indexOf('  ' + service + ':');
    assert.notEqual(start, -1, service + ' service must exist');
    const next = lines.findIndex((line, index) => index > start && /^  [a-z][a-z0-9_-]*:$/.test(line));
    const block = lines.slice(start, next < 0 ? lines.length : next).join('\n');
    assert.match(block, /cap_drop:\s*\[ALL\]/, service + ' must drop all Linux capabilities');
    assert.match(block, /no-new-privileges:true/, service + ' must prevent privilege escalation');
  }
});
