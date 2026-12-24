# WAYLINE RADIO API

Base path: `/api/v1`. JSON is used for API request/response bodies unless an audio upload is being sent. Admin calls require `Authorization: Bearer <token>` and an `X-Company-ID: <uuid>` header. Company membership is checked on the server for every admin request.

## Public
- `GET /health` — API/database readiness; returns HTTP 200 when the database is ready and reports Icecast separately as `streaming_engine` plus the boolean `streaming_ready`. It also reports `collector` and `broadcaster` heartbeat states (`healthy`, `stale`, `missing` or `unknown`) and `workers_ready`; worker freshness is 90 seconds. Worker status is diagnostic and does not make API liveness depend on optional workers.
- `GET /public/stations` — active public stations, stream type and live status.
- `GET /public/stations/:slug` — one active station.
- `GET /public/announcements?limit=10` — approved/scheduled/published announcements whose scheduled time has arrived, including `priority` (0 normal to 5 highest), optional `expires_at`, `created_at`, `scheduled_at`, `published_at` and available TTS languages. Higher-priority items are returned and played first; items at the same priority retain oldest-first ordering. The listener PWA uses these timestamps to enqueue only announcements published or scheduled during the current listening session.
- `GET|HEAD /public/announcements/:id/audio/:language` — streams a generated announcement MP3 for `tg`, `ru` or `en` when the announcement is public and due. Supports one byte range (`Range: bytes=start-end`, `bytes=start-` or `bytes=-suffix`): valid ranges return `206 Partial Content` with `Content-Range` and `Accept-Ranges`; unsatisfiable or multi-range requests return `416`; `HEAD` returns the corresponding headers without a body.
- For configured cross-origin origins, `HEAD` is included in allowed methods and `Accept-Ranges`, `Content-Range` and `Content-Disposition` are exposed to browser clients.
- `GET /stream/:slug` — proxied live audio from the private Icecast mount.

## Authentication
- `POST /auth/login` — accepts `{ "email": "...", "password": "..." }`; returns a signed, time-limited token, user and permitted companies.

## Administration
- `GET /admin/dashboard`
- `GET /admin/analytics?days=7` — company-scoped completed stream connections, total and average connection duration, daily trends, connections in the last 24 hours and active connections aggregated from database heartbeats across API replicas (15-minute freshness window, with a local fallback when a session insert fails; days are clamped to 1–30). Completed sessions are pruned by the collector 90 days after they end by default; active sessions are retained until closed. Set `LISTENER_SESSION_RETENTION_DAYS` (1–3650) to change the retention period.
  Summary metrics include completed sessions whose start timestamp is within the requested rolling window (relative to query time), using the full session duration. Daily rows represent the requested UTC calendar dates including today, and assign the entire completed session to its UTC start date; they do not split duration across midnight. Daily totals can therefore differ from the rolling summary. `sessions_24h` counts completed sessions started in the last 24 hours within the selected summary window; active connections is an estimate independent of these date windows.
  New sessions begin on the first nonempty data chunk accepted for forwarding by the API, and analytics writes do not delay forwarding. An empty successful upstream connection is not recorded. Older records retain the legacy successful-HTTP-connection definition and may include empty connections. Both summary and daily rows include `payload_sessions` and `legacy_connection_sessions`, which partition the existing `sessions` total. The existing duration fields and connection counts cover both kinds for compatibility; they do not identify unique people or prove actual playback.
- `GET /admin/companies`; `POST /admin/companies` (platform administrator only)
- `GET /admin/stations` — company stations with managed Icecast live status and `row_version`; `PATCH /admin/stations/:id` (send the returned `row_version`; stale edits receive HTTP 409)
- `GET /admin/tracks`; `POST /admin/tracks`; `PATCH /admin/tracks/:id` (metadata and rights updates; send the `row_version` from the track response to reject stale edits with HTTP 409); `POST /admin/tracks/:id/audio`; `DELETE /admin/tracks/:id`
- `GET /admin/sources`; `POST /admin/sources`; `PATCH /admin/sources/:id`
- `GET /admin/information` (includes `row_version`); `PATCH /admin/information/:id` (send `row_version`; stale edits receive HTTP 409) — collected feed items include `published_at` normalized to UTC when RSS `pubDate`, Atom `published`/`updated` or Dublin Core `dc:date` is valid; otherwise it is `null`.
- `GET /admin/announcements` (includes `row_version`); `POST /admin/announcements`; `PATCH /admin/announcements/:id` (send `row_version` to edit draft/cancelled translations, set priority 0–5 and an optional expiry time, approve, schedule or cancel; stale edits receive HTTP 409)

## Managed audio upload
Create the track metadata first, then send the audio file as the raw request body to `POST /admin/tracks/:id/audio`. Set the media `Content-Type` and `X-Audio-Filename` headers. Uploads are limited to 30 MiB, checked against supported audio signatures and normalized to MP3 by FFmpeg. The broadcaster uses managed uploads; an external `audio_url` alone is not broadcast by the integrated engine.

## Rights and publication rules
A track is broadcast-eligible only when its rights metadata is complete and explicitly verified, its license is in date, its proof URL is safe HTTPS, and a normalized managed MP3 upload exists. The API stores declarations and proof references; it does not independently certify legal rights.

Information items and announcements must have complete Tajik, Russian and English title/body fields before approval. RSS items enter a pending review queue and are never automatically broadcast. Optional TTS output is stored separately. The listener PWA can automatically play due announcement audio after the listener starts the radio, with a per-browser opt-out and local music ducking; direct Icecast clients still receive music only.

All company-owned reads and writes are scoped to the authenticated company membership.


## Company team and invitations

- `GET /api/v1/admin/members` — list members and company-scoped roles.
- `PATCH /api/v1/admin/members/:userId` — change a role. Company administrators may assign `editor` or `viewer`; only platform administrators may assign `company_admin`.
- `DELETE /api/v1/admin/members/:userId` — remove company access. The last company administrator and the current user's own membership cannot be removed.
- `GET /api/v1/admin/invitations` — list pending invitations.
- `POST /api/v1/admin/invitations` — create a seven-day, single-use invitation. The plaintext token is returned once; only its SHA-256 digest is stored. Each company may have at most 50 pending invitations; the limit is enforced while holding the company row lock.
- `DELETE /api/v1/admin/invitations/:invitationId` — revoke a pending invitation.
- `POST /api/v1/auth/accept-invitation` — accept a token with a password. New accounts must use at least 12 characters; existing accounts must verify their current password.

Invitation email delivery is not configured. Administrators must copy the generated `/invite?token=...` URL and deliver it through a trusted channel.


## TTS recovery

- `POST /api/v1/admin/information/:id/retry-tts` — reset a failed approved information item's TTS state and enqueue it for the collector.
- `POST /api/v1/admin/announcements/:id/retry-tts` — reset a failed approved or scheduled announcement's TTS state.

Both operations are company-scoped, refuse records with a live ten-minute TTS claim, reset attempts and retry metadata, clear the audio manifest so the worker can regenerate all three languages, and write an audit event. They return HTTP 202 when queued.


## Audit trail

- `GET /api/v1/admin/audit-logs?limit=50&offset=0` — company-scoped, newest-first audit events. Only company administrators and platform administrators can read the trail. `limit` is 1–100 and `offset` is 0–5000; responses include `has_more` for bounded pagination.
