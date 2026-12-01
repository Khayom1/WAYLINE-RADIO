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
    assert.match(block, /read_only: true/, service + ' must use a read-only root filesystem');
    assert.match(block, /tmpfs:/, service + ' must declare writable temporary storage');
  }
});


test('service processes run directly as Node and only receive required writable volumes', () => {
  const lines = compose.split('\n');
  const blockFor = service => {
    const start = lines.indexOf('  ' + service + ':');
    const next = lines.findIndex((line, index) => index > start && /^  [a-z][a-z0-9_-]*:$/.test(line));
    return lines.slice(start, next < 0 ? lines.length : next).join('\n');
  };
  assert.match(blockFor('api'), /command: \["node", "apps\/api\/src\/server\.js"\]/);
  assert.match(blockFor('api'), /wayline_tts:\/var\/wayline-tts:ro/);
  assert.match(blockFor('broadcaster'), /command: \["node", "apps\/worker\/src\/broadcaster\.js"\]/);
  assert.match(blockFor('broadcaster'), /wayline_media:\/var\/wayline-media:ro/);
  assert.match(blockFor('broadcaster'), /\/var\/wayline-broadcast:rw,noexec,nosuid/);
  assert.match(blockFor('collector'), /command: \["node", "apps\/worker\/src\/collector\.js"\]/);
});


test('production image dependency installation disables package lifecycle scripts', async () => {
  const dockerfile = await readFile(new URL('../Dockerfile', import.meta.url), 'utf8');
  assert.match(dockerfile, /npm install --omit=dev --ignore-scripts/);
});


test('deployment instructions use the direct Node admin bootstrap in the hardened read-only container', async () => {
  const deployment = await readFile(new URL('../docs/DEPLOYMENT.md', import.meta.url), 'utf8');
  assert.match(deployment, /docker compose exec api node scripts\/create-admin\.mjs/);
  assert.match(deployment, /read-only root filesystems/);
});
