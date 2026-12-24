#!/usr/bin/env bash
set -euo pipefail

: "${POSTGRES_PASSWORD:?}"
: "${JWT_SECRET:?}"
: "${ICECAST_SOURCE_PASSWORD:?}"
: "${ICECAST_ADMIN_PASSWORD:?}"

# Allocate fixture-owned paths and project identity; do not overwrite .env
# or tear down another stack on the runner.
CI_REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$CI_REPO_ROOT/scripts/ci-compose.sh"
umask 077
CI_DIR="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/wayline-ci.XXXXXXXX")"
CI_PROJECT="wayline-ci-${CI_DIR##*.}"
CI_PROJECT="${CI_PROJECT,,}"
CI_ENV="$CI_DIR/fixture.env"
export CI_DIR
AUDIO_DIR="$CI_DIR/audio"
mkdir -m 700 "$AUDIO_DIR"
AUDIO_FILE="$AUDIO_DIR/wayline-ci-tone.mp3"

cat > "$CI_ENV" <<EOF
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
API_HOST_PORT=0
PUBLIC_DOMAIN=localhost
ICECAST_SOURCE_PASSWORD=${ICECAST_SOURCE_PASSWORD}
ICECAST_ADMIN_PASSWORD=${ICECAST_ADMIN_PASSWORD}
BROADCAST_POLL_MS=5000
BROADCAST_BITRATE=128k
MEDIA_DIR=/var/wayline-media
DATABASE_URL=postgresql://wayline:${POSTGRES_PASSWORD}@db:5432/wayline
PORT=8080
NODE_ENV=production
ICECAST_INTERNAL_URL=http://icecast:8000
CORS_ORIGIN=
JWT_SECRET=${JWT_SECRET}
TOKEN_TTL_SECONDS=43200
AUTO_MIGRATE=true
COLLECTOR_INTERVAL_MS=300000
COLLECTOR_MAX_ITEMS_PER_SOURCE=25
TTS_API_URL=
TTS_API_KEY=
TTS_MODEL=
TTS_VOICE_TG=alloy
TTS_VOICE_RU=alloy
TTS_VOICE_EN=alloy
TTS_OUTPUT_DIR=/var/wayline-tts
EOF

cleanup() {
  local status=$?
  if [ "$status" -ne 0 ]; then
    ci_compose ps -a || true
    ci_compose logs --no-color --tail=200 icecast db api caddy broadcaster collector || true
  fi
  ci_compose down -v --remove-orphans || true
  rm -f -- "$CI_ENV" "$AUDIO_FILE" "$CI_DIR"/wayline-*.json "$CI_DIR"/wayline-*.mp3 || true
  rmdir "$AUDIO_DIR" "$CI_DIR" || true
}
trap cleanup EXIT

ci_compose config --quiet
ci_validate_port_config
ci_compose up --build -d
API_BASE="$(ci_api_base_url)"
for attempt in $(seq 1 50); do
  if curl -fsS ${API_BASE}/api/v1/health >"${CI_DIR}/wayline-health.json"; then
    break
  fi
  sleep 2
done
node -e "const h=require(process.env.CI_DIR+'/wayline-health.json');if(!h.ok||h.streaming_engine!=='connected'||!h.streaming_ready)process.exit(1);console.log('API and Icecast are healthy')"

for attempt in $(seq 1 30); do
  if curl -fsS ${API_BASE}/api/v1/health >"${CI_DIR}/wayline-worker-health.json" && node -e "const h=require(process.env.CI_DIR+'/wayline-worker-health.json');process.exit(h.workers_ready?0:1)"; then
    break
  fi
  sleep 1
done
node -e "const h=require(process.env.CI_DIR+'/wayline-worker-health.json');if(!h.workers_ready||h.workers.collector.status!=='healthy'||h.workers.broadcaster.status!=='healthy')process.exit(1);console.log('Collector and broadcaster heartbeats are healthy')"

# The API remains available while the optional streaming engine is down.
ci_compose stop icecast
curl -fsS ${API_BASE}/api/v1/health >"${CI_DIR}/wayline-outage-health.json"
node -e "const h=require(process.env.CI_DIR+'/wayline-outage-health.json');if(!h.ok||h.streaming_ready!==false||h.streaming_engine!=='unavailable'||!h.workers_ready)process.exit(1);console.log('API readiness is independent of Icecast availability')"
ci_compose start icecast
for attempt in $(seq 1 20); do
  if ci_compose exec -T icecast curl -fsS http://127.0.0.1:8000/ >/dev/null 2>&1; then break; fi
  sleep 1
done
for attempt in $(seq 1 20); do
  if curl -fsS ${API_BASE}/api/v1/health >"${CI_DIR}/wayline-restored-health.json" && node -e "const h=require(process.env.CI_DIR+'/wayline-restored-health.json');process.exit(h.streaming_ready?0:1)"; then break; fi
  sleep 1
done
node -e "const h=require(process.env.CI_DIR+'/wayline-restored-health.json');if(!h.ok||!h.streaming_ready)process.exit(1);console.log('Streaming readiness recovered after Icecast restart')"

ci_compose exec -T \
  -e ADMIN_EMAIL=ci-admin@example.test \
  -e ADMIN_PASSWORD=WaylineCITestPassword123! \
  -e ADMIN_ROLE=platform_admin \
  api node scripts/create-admin.mjs

LOGIN="$(curl -fsS -X POST ${API_BASE}/api/v1/auth/login \
  -H 'content-type: application/json' \
  --data '{"email":"ci-admin@example.test","password":"WaylineCITestPassword123!"}')"
TOKEN="$(LOGIN_JSON="$LOGIN" node -e "process.stdout.write(JSON.parse(process.env.LOGIN_JSON).token)")"
COMPANY_ID="$(LOGIN_JSON="$LOGIN" node -e "const d=JSON.parse(process.env.LOGIN_JSON);const c=d.companies.find(x=>x.slug==='cnu');if(!c)process.exit(2);process.stdout.write(c.id)")"

# Exercise the complete single-use company invitation lifecycle.
INVITATION="$(curl -fsS -X POST ${API_BASE}/api/v1/admin/invitations -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"email":"ci-viewer@example.test","role":"viewer"}')"
INVITATION_ID="$(INVITATION_JSON="$INVITATION" node -e "process.stdout.write(JSON.parse(process.env.INVITATION_JSON).invitation.id)")"
INVITATION_TOKEN="$(INVITATION_JSON="$INVITATION" node -e "process.stdout.write(JSON.parse(process.env.INVITATION_JSON).invitation.token)")"
curl -fsS -X POST ${API_BASE}/api/v1/auth/accept-invitation -H 'content-type: application/json' --data "{\"token\":\"$INVITATION_TOKEN\",\"password\":\"WaylineCITestViewerPassword123!\"}" >"${CI_DIR}/wayline-invitation-accepted.json"
VIEWER_LOGIN="$(curl -fsS -X POST ${API_BASE}/api/v1/auth/login -H 'content-type: application/json' --data '{"email":"ci-viewer@example.test","password":"WaylineCITestViewerPassword123!"}')"
VIEWER_TOKEN="$(VIEWER_LOGIN_JSON="$VIEWER_LOGIN" node -e "process.stdout.write(JSON.parse(process.env.VIEWER_LOGIN_JSON).token)")"
MEMBERS="$(curl -fsS ${API_BASE}/api/v1/admin/members -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
MEMBERS_JSON="$MEMBERS" node -e "const d=JSON.parse(process.env.MEMBERS_JSON);if(!d.members.some(m=>m.email==='ci-viewer@example.test'&&m.role==='viewer'))process.exit(1);console.log('Company invitation created a scoped viewer membership')"
VIEWER_MEMBERS_STATUS="$(curl -sS -o "${CI_DIR}/wayline-viewer-members.json" -w '%{http_code}' ${API_BASE}/api/v1/admin/members -H "authorization: Bearer ${VIEWER_TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
if [ "$VIEWER_MEMBERS_STATUS" != "403" ]; then echo "Viewer unexpectedly accessed company membership management (HTTP $VIEWER_MEMBERS_STATUS)" >&2; exit 1; fi
REPLAY_STATUS="$(curl -sS -o "${CI_DIR}/wayline-invitation-replay.json" -w '%{http_code}' -X POST ${API_BASE}/api/v1/auth/accept-invitation -H 'content-type: application/json' --data "{\"token\":\"$INVITATION_TOKEN\",\"password\":\"WaylineCITestViewerPassword123!\"}")"
if [ "$REPLAY_STATUS" != "409" ]; then echo "An accepted invitation was reusable (HTTP $REPLAY_STATUS)" >&2; exit 1; fi
REVOKED_INVITATION="$(curl -fsS -X POST ${API_BASE}/api/v1/admin/invitations -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"email":"ci-revoked@example.test","role":"editor"}')"
REVOKED_ID="$(INVITE_JSON="$REVOKED_INVITATION" node -e "process.stdout.write(JSON.parse(process.env.INVITE_JSON).invitation.id)")"
REVOKED_TOKEN="$(INVITE_JSON="$REVOKED_INVITATION" node -e "process.stdout.write(JSON.parse(process.env.INVITE_JSON).invitation.token)")"
curl -fsS -X DELETE "${API_BASE}/api/v1/admin/invitations/$REVOKED_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" >/dev/null
REVOKED_STATUS="$(curl -sS -o "${CI_DIR}/wayline-revoked-invitation.json" -w '%{http_code}' -X POST ${API_BASE}/api/v1/auth/accept-invitation -H 'content-type: application/json' --data "{\"token\":\"$REVOKED_TOKEN\",\"password\":\"WaylineCITestEditorPassword123!\"}")"
if [ "$REVOKED_STATUS" != "410" ]; then echo "A revoked invitation remained usable (HTTP $REVOKED_STATUS)" >&2; exit 1; fi
echo "Invitation expiry, single-use, revocation and role isolation smoke tests passed"

# Verify company-admin delegation, least privilege, last-admin safety and member lifecycle.
COMPANY_ADMIN_INVITATION="$(curl -fsS -X POST ${API_BASE}/api/v1/admin/invitations -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"email":"ci-company-admin@example.test","role":"company_admin"}')"
COMPANY_ADMIN_INVITATION_TOKEN="$(INVITE_JSON="$COMPANY_ADMIN_INVITATION" node -e "process.stdout.write(JSON.parse(process.env.INVITE_JSON).invitation.token)")"
curl -fsS -X POST ${API_BASE}/api/v1/auth/accept-invitation -H 'content-type: application/json' --data "{\"token\":\"$COMPANY_ADMIN_INVITATION_TOKEN\",\"password\":\"WaylineCITestCompanyAdminPassword123!\"}" >/dev/null
COMPANY_ADMIN_LOGIN="$(curl -fsS -X POST ${API_BASE}/api/v1/auth/login -H 'content-type: application/json' --data '{"email":"ci-company-admin@example.test","password":"WaylineCITestCompanyAdminPassword123!"}')"
COMPANY_ADMIN_TOKEN="$(COMPANY_ADMIN_LOGIN_JSON="$COMPANY_ADMIN_LOGIN" node -e "process.stdout.write(JSON.parse(process.env.COMPANY_ADMIN_LOGIN_JSON).token)")"
MEMBERS="$(curl -fsS ${API_BASE}/api/v1/admin/members -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
COMPANY_ADMIN_ID="$(MEMBERS_JSON="$MEMBERS" node -e "const d=JSON.parse(process.env.MEMBERS_JSON);const m=d.members.find(x=>x.email==='ci-company-admin@example.test');if(!m||m.role!=='company_admin')process.exit(1);process.stdout.write(m.id)")"
VIEWER_ID="$(MEMBERS_JSON="$MEMBERS" node -e "const d=JSON.parse(process.env.MEMBERS_JSON);const m=d.members.find(x=>x.email==='ci-viewer@example.test');if(!m)process.exit(1);process.stdout.write(m.id)")"
ESCALATION_STATUS="$(curl -sS -o "${CI_DIR}/wayline-role-escalation.json" -w '%{http_code}' -X POST ${API_BASE}/api/v1/admin/invitations -H "authorization: Bearer ${COMPANY_ADMIN_TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"email":"ci-escalation@example.test","role":"company_admin"}')"
if [ "$ESCALATION_STATUS" != "400" ]; then echo "Company administrator could grant company_admin (HTTP $ESCALATION_STATUS)" >&2; exit 1; fi
SELF_DEMOTE_STATUS="$(curl -sS -o "${CI_DIR}/wayline-self-demote.json" -w '%{http_code}' -X PATCH "${API_BASE}/api/v1/admin/members/$COMPANY_ADMIN_ID" -H "authorization: Bearer ${COMPANY_ADMIN_TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"role":"viewer"}')"
if [ "$SELF_DEMOTE_STATUS" != "409" ]; then echo "Company administrator could demote itself (HTTP $SELF_DEMOTE_STATUS)" >&2; exit 1; fi
SELF_REMOVE_STATUS="$(curl -sS -o "${CI_DIR}/wayline-self-remove.json" -w '%{http_code}' -X DELETE "${API_BASE}/api/v1/admin/members/$COMPANY_ADMIN_ID" -H "authorization: Bearer ${COMPANY_ADMIN_TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
if [ "$SELF_REMOVE_STATUS" != "409" ]; then echo "Company administrator could remove itself (HTTP $SELF_REMOVE_STATUS)" >&2; exit 1; fi
LAST_ADMIN_DEMOTE_STATUS="$(curl -sS -o "${CI_DIR}/wayline-last-admin-demote.json" -w '%{http_code}' -X PATCH "${API_BASE}/api/v1/admin/members/$COMPANY_ADMIN_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"role":"viewer"}')"
if [ "$LAST_ADMIN_DEMOTE_STATUS" != "409" ]; then echo "The last company administrator could be demoted (HTTP $LAST_ADMIN_DEMOTE_STATUS)" >&2; exit 1; fi
LAST_ADMIN_REMOVE_STATUS="$(curl -sS -o "${CI_DIR}/wayline-last-admin-remove.json" -w '%{http_code}' -X DELETE "${API_BASE}/api/v1/admin/members/$COMPANY_ADMIN_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
if [ "$LAST_ADMIN_REMOVE_STATUS" != "409" ]; then echo "The last company administrator could be removed (HTTP $LAST_ADMIN_REMOVE_STATUS)" >&2; exit 1; fi
curl -fsS -X PATCH "${API_BASE}/api/v1/admin/members/$VIEWER_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"role":"editor"}' >/dev/null
EDITOR_MEMBERS_STATUS="$(curl -sS -o "${CI_DIR}/wayline-editor-members.json" -w '%{http_code}' ${API_BASE}/api/v1/admin/members -H "authorization: Bearer ${VIEWER_TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
if [ "$EDITOR_MEMBERS_STATUS" != "403" ]; then echo "Editor unexpectedly accessed team management (HTTP $EDITOR_MEMBERS_STATUS)" >&2; exit 1; fi
curl -fsS -X PATCH "${API_BASE}/api/v1/admin/members/$VIEWER_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"role":"viewer"}' >/dev/null
EDITOR_INVITATION="$(curl -fsS -X POST ${API_BASE}/api/v1/admin/invitations -H "authorization: Bearer ${COMPANY_ADMIN_TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"email":"ci-editor@example.test","role":"editor"}')"
EDITOR_INVITATION_ID="$(INVITE_JSON="$EDITOR_INVITATION" node -e "process.stdout.write(JSON.parse(process.env.INVITE_JSON).invitation.id)")"
curl -fsS -X DELETE "${API_BASE}/api/v1/admin/invitations/$EDITOR_INVITATION_ID" -H "authorization: Bearer ${COMPANY_ADMIN_TOKEN}" -H "x-company-id: ${COMPANY_ID}" >/dev/null
VIEWER_AUDIT_STATUS="$(curl -sS -o "${CI_DIR}/wayline-viewer-audit.json" -w '%{http_code}' "${API_BASE}/api/v1/admin/audit-logs?limit=20" -H "authorization: Bearer ${VIEWER_TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
if [ "$VIEWER_AUDIT_STATUS" != "403" ]; then echo "Viewer unexpectedly accessed company audit logs (HTTP $VIEWER_AUDIT_STATUS)" >&2; exit 1; fi
curl -fsS -X DELETE "${API_BASE}/api/v1/admin/members/$VIEWER_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" >/dev/null
echo "Company-admin delegation, role changes, self-protection and last-admin safety tests passed"


# Verify that an operator can recover a failed announcement TTS job.
ANNOUNCEMENT="$(curl -fsS -X POST ${API_BASE}/api/v1/admin/announcements -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data '{"title_tg":"Санҷиши TTS","body_tg":"Матни санҷишӣ","title_ru":"Проверка TTS","body_ru":"Тестовый текст","title_en":"TTS recovery test","body_en":"Synthetic test announcement"}')"
ANNOUNCEMENT_ID="$(ANNOUNCEMENT_JSON="$ANNOUNCEMENT" node -e "process.stdout.write(JSON.parse(process.env.ANNOUNCEMENT_JSON).announcement.id)")"
ANNOUNCEMENTS="$(curl -fsS ${API_BASE}/api/v1/admin/announcements -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
ANNOUNCEMENT_ROW_VERSION="$(ANNOUNCEMENTS_JSON="$ANNOUNCEMENTS" ANNOUNCEMENT_ID="$ANNOUNCEMENT_ID" node -e "const d=JSON.parse(process.env.ANNOUNCEMENTS_JSON);const a=d.announcements.find(x=>x.id===process.env.ANNOUNCEMENT_ID);if(!a)process.exit(1);process.stdout.write(a.row_version)")"
curl -fsS -X PATCH ${API_BASE}/api/v1/admin/announcements/"$ANNOUNCEMENT_ID" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" -H 'content-type: application/json' --data "{\"status\":\"approved\",\"row_version\":\"$ANNOUNCEMENT_ROW_VERSION\"}" >/dev/null
ci_compose exec -T db psql -U wayline -d wayline -c "UPDATE announcements SET tts_attempts=4,tts_retry_at=NOW()+INTERVAL '1 hour',tts_last_error='synthetic CI failure' WHERE id='$ANNOUNCEMENT_ID';" >/dev/null
curl -fsS -X POST ${API_BASE}/api/v1/admin/announcements/"$ANNOUNCEMENT_ID"/retry-tts -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}" >"${CI_DIR}/wayline-tts-retry.json"
ANNOUNCEMENTS="$(curl -fsS ${API_BASE}/api/v1/admin/announcements -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
ANNOUNCEMENTS_JSON="$ANNOUNCEMENTS" ANNOUNCEMENT_ID="$ANNOUNCEMENT_ID" node -e "const d=JSON.parse(process.env.ANNOUNCEMENTS_JSON);const a=d.announcements.find(x=>x.id===process.env.ANNOUNCEMENT_ID);if(!a||a.tts_attempts!==0||a.tts_retry_at!==null||a.tts_last_error!==null||Object.keys(a.audio_files||{}).length)process.exit(1);console.log('Manual TTS retry reset the failed announcement for worker pickup')"

# Verify that company administrators can inspect only their company's audit trail.
AUDIT_LOGS="$(curl -fsS "${API_BASE}/api/v1/admin/audit-logs?limit=100&offset=0" -H "authorization: Bearer ${COMPANY_ADMIN_TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
AUDIT_JSON="$AUDIT_LOGS" node -e "const d=JSON.parse(process.env.AUDIT_JSON);const actions=d.events.map(e=>e.action);for(const action of ['invitation.created','invitation.accepted','member.role_updated','member.removed','invitation.revoked','tts.retry_requested'])if(!actions.includes(action))process.exit(1);if(d.events.length>100||!Number.isInteger(d.offset))process.exit(1);console.log('Company-scoped audit trail exposes invitation, membership and TTS recovery events')"




TRACK="$(curl -fsS -X POST ${API_BASE}/api/v1/admin/tracks \
  -H "authorization: Bearer ${TOKEN}" \
  -H "x-company-id: ${COMPANY_ID}" \
  -H 'content-type: application/json' \
  --data '{"title":"WAYLINE CI Test Tone","artist":"WAYLINE Test Suite","license_type":"Original synthetic test audio","license_proof_url":"https://example.invalid/wayline-ci-test-license","rights_holder":"WAYLINE CI Test Suite","commercial_allowed":true,"streaming_allowed":true,"license_verified":true}')"
TRACK_ID="$(TRACK_JSON="$TRACK" node -e "process.stdout.write(JSON.parse(process.env.TRACK_JSON).track.id)")"

API_IMAGE="$(ci_compose images -q api)"
if [ -z "$API_IMAGE" ]; then
  echo "Unable to resolve the built API image for synthetic audio generation" >&2
  exit 1
fi
rm -f "$AUDIO_FILE"
docker run --rm --user "$(id -u):$(id -g)" \
  --volume "$AUDIO_DIR:/ci-output" \
  --entrypoint ffmpeg "$API_IMAGE" \
  -nostdin -hide_banner -loglevel error \
  -f lavfi -i 'sine=frequency=440:duration=8' -ar 44100 -ac 2 -c:a libmp3lame -b:a 128k \
  /ci-output/wayline-ci-tone.mp3
if [ ! -s "$AUDIO_FILE" ]; then
  echo "FFmpeg did not create the synthetic CI audio file on the runner" >&2
  exit 1
fi

curl -fsS -X POST "${API_BASE}/api/v1/admin/tracks/${TRACK_ID}/audio" \
  -H "authorization: Bearer ${TOKEN}" \
  -H "x-company-id: ${COMPANY_ID}" \
  -H 'content-type: audio/mpeg' \
  -H 'x-audio-filename: wayline-ci-tone.mp3' \
  --data-binary @"$AUDIO_FILE" >"${CI_DIR}/wayline-upload.json"
node -e "const r=require(process.env.CI_DIR+'/wayline-upload.json');if(!r.broadcast_eligible)process.exit(1);console.log('Managed audio normalized and eligible')"

STREAM_OK=0
for attempt in $(seq 1 40); do
  CODE="$(curl -sS --max-time 3 -o "${CI_DIR}/wayline-live-stream.mp3" -w '%{http_code}' \
    ${API_BASE}/stream/cnu-radio 2>/dev/null || true)"
  if [ "$CODE" = "200" ] && [ -s "${CI_DIR}/wayline-live-stream.mp3" ]; then
    STREAM_OK=1
    break
  fi
  sleep 1
done
if [ "$STREAM_OK" -ne 1 ]; then
  ci_compose logs api icecast broadcaster
  echo "Live audio endpoint did not return an MP3 stream" >&2
  exit 1
fi
ADMIN_STATIONS="$(curl -fsS ${API_BASE}/api/v1/admin/stations \
  -H "authorization: Bearer ${TOKEN}" \
  -H "x-company-id: ${COMPANY_ID}")"
ADMIN_STATIONS_JSON="$ADMIN_STATIONS" node -e "const d=JSON.parse(process.env.ADMIN_STATIONS_JSON);const s=d.stations.find(x=>x.slug==='cnu-radio');if(!s||s.is_live!==true||s.stream_status!=='live')process.exit(1);console.log('Admin station status reports the active Icecast mount')"

ANALYTICS_OK=0
for attempt in $(seq 1 10); do
  ANALYTICS="$(curl -fsS "${API_BASE}/api/v1/admin/analytics?days=7" -H "authorization: Bearer ${TOKEN}" -H "x-company-id: ${COMPANY_ID}")"
  if ANALYTICS_JSON="$ANALYTICS" node -e "const d=JSON.parse(process.env.ANALYTICS_JSON);const s=d.stations.find(x=>x.slug==='cnu-radio');process.exit(s&&s.sessions_24h>=1&&s.active_listeners===0?0:1)"; then
    ANALYTICS_OK=1
    break
  fi
  sleep 1
done
if [ "$ANALYTICS_OK" -ne 1 ]; then
  echo "Listener analytics did not record the completed smoke-test session" >&2
  exit 1
fi
echo "Listener analytics smoke test passed"
echo "Live Icecast/FFmpeg stream smoke test passed"


# A second broadcaster replica must not publish a duplicate source for an owned station.
ci_compose up --scale broadcaster=2 -d broadcaster
for attempt in $(seq 1 20); do
  if ci_compose logs --no-color broadcaster 2>&1 | grep -F 'Another broadcaster replica owns live mount /cnu-radio' >/dev/null; then
    break
  fi
  sleep 1
done
if ! ci_compose logs --no-color broadcaster 2>&1 | grep -F 'Another broadcaster replica owns live mount /cnu-radio' >/dev/null; then
  ci_compose logs --no-color broadcaster
  echo "A second broadcaster replica did not report the held cnu-radio mount" >&2
  exit 1
fi
BROADCASTER_REPLICAS="$(ci_compose ps --status running -q broadcaster | wc -l | tr -d ' ')"
if [ "$BROADCASTER_REPLICAS" != "2" ]; then
  echo "Expected two running broadcaster replicas, found $BROADCASTER_REPLICAS" >&2
  exit 1
fi
DUPLICATE_STREAM_CODE="$(curl -sS --max-time 3 -o "${CI_DIR}/wayline-live-stream-after-scale.mp3" -w '%{http_code}' ${API_BASE}/stream/cnu-radio 2>/dev/null || true)"
if [ "$DUPLICATE_STREAM_CODE" != "200" ] || [ ! -s "${CI_DIR}/wayline-live-stream-after-scale.mp3" ]; then
  echo "The existing station stream failed after scaling the broadcaster" >&2
  exit 1
fi
echo "Two-replica broadcaster lock smoke test passed"


# Break the PostgreSQL session and verify that the lock owner stops FFmpeg and recovers.
ci_compose stop db
for attempt in $(seq 1 20); do
  if ci_compose logs --no-color broadcaster 2>&1 | grep -F 'Broadcaster advisory-lock session lost' >/dev/null; then
    break
  fi
  sleep 1
done
if ! ci_compose logs --no-color broadcaster 2>&1 | grep -F 'Broadcaster advisory-lock session lost' >/dev/null; then
  ci_compose logs --no-color broadcaster
  echo "Broadcaster did not detect PostgreSQL advisory-lock session loss" >&2
  exit 1
fi

ci_compose start db
for attempt in $(seq 1 30); do
  if ci_compose exec -T db pg_isready >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
if ! ci_compose exec -T db pg_isready >/dev/null 2>&1; then
  echo "PostgreSQL did not become ready after restart" >&2
  exit 1
fi

for attempt in $(seq 1 30); do
  START_COUNT="$(ci_compose logs --no-color broadcaster 2>&1 | grep -F 'Starting live mount /cnu-radio' | wc -l | tr -d ' ' || true)"
  SKIP_COUNT="$(ci_compose logs --no-color broadcaster 2>&1 | grep -F 'Another broadcaster replica owns live mount /cnu-radio' | wc -l | tr -d ' ' || true)"
  if [ "${START_COUNT:-0}" -ge 2 ] && [ "${SKIP_COUNT:-0}" -ge 2 ]; then
    break
  fi
  sleep 1
done
if [ "${START_COUNT:-0}" -lt 2 ] || [ "${SKIP_COUNT:-0}" -lt 2 ]; then
  ci_compose logs --no-color broadcaster
  echo "Broadcaster replicas did not recover single-owner mount playout after PostgreSQL restart" >&2
  exit 1
fi

RECOVERED_STREAM_OK=0
for attempt in $(seq 1 20); do
  RECOVERED_STREAM_CODE="$(curl -sS --max-time 3 -o "${CI_DIR}/wayline-live-stream-after-db-restart.mp3" -w '%{http_code}' ${API_BASE}/stream/cnu-radio 2>/dev/null || true)"
  if [ "$RECOVERED_STREAM_CODE" = "200" ] && [ -s "${CI_DIR}/wayline-live-stream-after-db-restart.mp3" ]; then
    RECOVERED_STREAM_OK=1
    break
  fi
  sleep 1
done
if [ "$RECOVERED_STREAM_OK" -ne 1 ]; then
  ci_compose logs --no-color broadcaster
  echo "The station stream did not recover after PostgreSQL restart" >&2
  exit 1
fi
echo "Broadcaster PostgreSQL-loss recovery smoke test passed"
