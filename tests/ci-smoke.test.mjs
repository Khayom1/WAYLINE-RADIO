import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('CI smoke script expands required environment variables in Bash', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  for (const name of ['POSTGRES_PASSWORD', 'JWT_SECRET', 'ICECAST_SOURCE_PASSWORD', 'ICECAST_ADMIN_PASSWORD']) {
    assert.ok(script.includes('$' + '{' + name + '}'), name + ' must be expanded by Bash');
    assert.ok(!script.includes('\\' + '$' + '{' + name), name + ' must not be escaped');
  }
});

test('Docker smoke test verifies API readiness during an Icecast outage and recovery', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /docker compose stop icecast/);
  assert.match(script, /streaming_ready!==false/);
  assert.match(script, /docker compose start icecast/);
  assert.match(script, /Streaming readiness recovered after Icecast restart/);
});

test('Docker smoke test authenticates and verifies completed listener analytics after streaming', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /\/api\/v1\/admin\/analytics\?days=7/);
  assert.match(script, /sessions_24h>=1/);
  assert.match(script, /active_listeners===0/);
  assert.match(script, /Listener analytics smoke test passed/);
});


test('Docker smoke test generates synthetic audio in a runner-mounted directory without docker cp', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /API_IMAGE="\$\(docker compose images -q api\)"/);
  assert.match(script, /--user "\$\(id -u\):\$\(id -g\)"/);
  assert.match(script, /--volume "\$AUDIO_DIR:\/ci-output"/);
  assert.match(script, /\/ci-output\/wayline-ci-tone\.mp3/);
  assert.match(script, /\[ ! -s "\$AUDIO_FILE" \]/);
  assert.match(script, /--data-binary @"\$AUDIO_FILE"/);
  assert.match(script, /rm -f "\$AUDIO_FILE"/);
  assert.doesNotMatch(script, /docker cp .*wayline-ci-tone/);
});

test('Docker smoke test waits for both worker heartbeats and checks they survive an Icecast outage', async () => {
  const source = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(source, /workers_ready\?0:1/);
  assert.match(source, /h\.workers\.collector\.status!=='healthy'/);
  assert.match(source, /h\.workers\.broadcaster\.status!=='healthy'/);
  assert.match(source, /h\.streaming_engine!=='unavailable'\|\|!h\.workers_ready/);
});

test('Docker smoke test exercises invitation acceptance, replay protection and role isolation', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /api\/v1\/admin\/invitations/);
  assert.match(script, /api\/v1\/auth\/accept-invitation/);
  assert.match(script, /ci-viewer@example\.test/);
  assert.match(script, /VIEWER_MEMBERS_STATUS/);
  assert.match(script, /REPLAY_STATUS/);
  assert.match(script, /REVOKED_STATUS/);
  assert.match(script, /Invitation expiry, single-use, revocation and role isolation smoke tests passed/);
});

test('Docker smoke test exercises operator recovery of a failed announcement TTS job', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /retry-tts/);
  assert.match(script, /synthetic CI failure/);
  assert.match(script, /Manual TTS retry reset the failed announcement for worker pickup/);
});

test('Docker smoke test verifies company-admin role boundaries and last-admin protection', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /ci-company-admin@example\.test/);
  assert.match(script, /ESCALATION_STATUS/);
  assert.match(script, /SELF_DEMOTE_STATUS/);
  assert.match(script, /SELF_REMOVE_STATUS/);
  assert.match(script, /LAST_ADMIN_DEMOTE_STATUS/);
  assert.match(script, /LAST_ADMIN_REMOVE_STATUS/);
  assert.match(script, /Company-admin delegation, role changes, self-protection and last-admin safety tests passed/);
});

test('Docker smoke test verifies company audit events and read-only isolation', async () => {
  const script = await readFile(new URL('../scripts/ci-smoke.sh', import.meta.url), 'utf8');
  assert.match(script, /api\/v1\/admin\/audit-logs/);
  assert.match(script, /invitation\.created/);
  assert.match(script, /tts\.retry_requested/);
  assert.match(script, /VIEWER_AUDIT_STATUS/);
});
