import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const compose = await readFile(new URL('../docker-compose.yml', import.meta.url), 'utf8');

test('API and worker containers drop Linux capabilities and disable privilege escalation', () => {
  for (const service of ['api', 'broadcaster', 'collector']) {
    const block = compose.split(new RegExp('^  ' + service + ':\\\\s*$', 'm'))[1]?.split(/^  [a-z][a-z0-9_-]*:\s*$/m)[0] || '';
    assert.match(block, /cap_drop:\s*\[ALL\]/, service + ' must drop all Linux capabilities');
    assert.match(block, /no-new-privileges:true/, service + ' must prevent privilege escalation');
  }
});
