# Live broadcasting runbook

## What runs the radio

The API accepts private managed audio uploads up to 30 MiB. All uploaded formats are validated by header signature and transcoded by FFmpeg to MP3 at 128 kbps, 44.1 kHz stereo (maximum one-hour duration and 64 MiB normalized output). The broadcaster worker checks every active station and its company's tracks, applies the same rights policy as the API, writes an FFmpeg concat playlist and starts an FFmpeg source process. That process re-encodes audio to MP3 and sends it to the private Icecast service. Listeners connect to the API at /stream/STATION-SLUG; the API proxies the stream from Icecast.

The seeded stations are cnu-radio and etl-radio. A newly created company gets a station and the broadcaster automatically discovers it through the database.

## Prepare production secrets

Use unique hexadecimal secrets so the Icecast startup template can safely substitute them:

- POSTGRES_PASSWORD: openssl rand -hex 32
- JWT_SECRET: openssl rand -hex 48
- ICECAST_SOURCE_PASSWORD: openssl rand -hex 32
- ICECAST_ADMIN_PASSWORD: openssl rand -hex 32

Do not commit .env or send these secrets in a public issue. Use a real domain in PUBLIC_DOMAIN and make its A/AAAA records point to the server. Open inbound TCP 80/443 and optionally UDP 443. Leave 5432 and 8000 private.

## Start and inspect

Run docker compose up --build -d, then docker compose ps. Inspect api, icecast and broadcaster logs if a mount does not appear. The API health endpoint reports database and Icecast reachability at /api/v1/health. A healthy Icecast service alone does not mean that a station has a source connected.

## Upload an authorized track

1. Connect the administration panel to the API.
2. Select a company and add track metadata.
3. Provide the original license evidence as an HTTPS URL, rights holder and exact license type.
4. Confirm the commercial and internet-streaming permissions only after checking the actual license and relevant territory.
5. Leave the public audio URL blank when using a managed upload.
6. Press Upload audio beside the track and choose the local audio file. The API accepts up to 30 MiB and checks the media signature as well as the declared extension.
7. Once the track passes the rights policy and the uploaded file exists, the broadcaster will include it during its next poll (normally within 15 seconds).

A track without the required rights flags, evidence, current term or managed file is not sent to Icecast. An external URL by itself is not loaded by the broadcaster.

## Test playback

Use the listener page and press Play. Direct mount endpoints are /stream/cnu-radio and /stream/etl-radio (replace the slug for other stations). A station with no eligible uploaded tracks returns HTTP 503 and remains off air.

## Common failures

- Icecast container unhealthy: inspect the Icecast logs and confirm both ICECAST passwords are set and contain only letters, numbers, underscore or hyphen.
- Broadcaster restarts: inspect FFmpeg output in broadcaster logs; verify the audio file is a supported playable format and the license fields pass policy checks.
- Upload returns 415: the browser's audio type or file signature does not match a supported format.
- Upload returns 413: file exceeds 30 MiB.
- Stream endpoint returns 503: there is no active FFmpeg source for that station yet, or Icecast is unreachable.
- Public HTTPS fails: check PUBLIC_DOMAIN DNS, firewall access to TCP 80/443 and Caddy logs.
- No sound in mobile browser: press Play (autoplay is intentionally not assumed), test the mount in another browser, and check the server's FFmpeg/Icecast logs.

## Operations

Back up the PostgreSQL volume and the wayline_media volume together. Do not delete either volume during an upgrade. Monitor disk usage: uploaded files persist in the media volume. Archived tracks are removed from the live playlist but their file is retained for recovery and may be removed later using a reviewed retention policy.

The collector generates TTS for approved and future-scheduled announcements ahead of their publication time; the public API still withholds each announcement until its scheduled time. After a listener presses Play, the PWA can automatically play due announcement TTS in the selected language, once per listener session, while ducking the music element. The setting is enabled by default and can be disabled by the listener. This is a browser-side overlay, not an insertion into the Icecast source: direct mount clients and third-party stream apps continue to receive music only. RSS stories are not automatically broadcast. Per-track scheduling, crossfade, live DJ controls and advertising insertion remain separate server-side broadcast features.


## TTS worker concurrency

TTS generation uses a ten-minute, UUID-backed database lease for each information item or announcement. The claim is an atomic update, so competing workers cannot synthesize the same row while its lease is current. The transaction ends before the external provider request; completion and retry updates require both the matching claim token and the row version. Expired claims can be recovered after a worker crash, while edits or cancellation invalidate stale worker results.


TTS jobs are selected from both information and announcement queues in alternating order. Each collector processes a bounded number of jobs concurrently; `TTS_CONCURRENCY` accepts 1–3 and defaults to 2. Database leases prevent two collector replicas from synthesizing the same row concurrently. Provider calls happen outside row-lock transactions, and each job's completion or retry update must still own the lease token and row version. Keep concurrency within the provider's rate and account limits.


## Broadcaster restart supervision

Each station's FFmpeg source is restarted with bounded exponential backoff after an unexpected exit: 5, 10, 20, 40, 80, 160 and then 300 seconds. A process that remained healthy for at least five minutes resets the next failure to the initial delay. A playlist-signature change is treated as a configuration update and is applied immediately rather than waiting for the failure backoff. Shutdown-driven exits do not schedule a restart.


## Announcement priority

Editors can assign announcement priority from 0 (normal) to 5 (highest) in the admin panel. The public API, listener PWA and TTS worker all order due work by descending priority, then oldest scheduled/publication time. Changing priority does not invalidate generated audio or reset its retry state. Priority is company-scoped and validated by both the API and PostgreSQL constraint.


## Announcement expiry

Editors may set an optional ISO-8601 expiry time for each announcement. Expiry must be later than both the current time and any scheduled publication time. Expired items are withheld from the public feed and audio endpoint, excluded from TTS generation, and filtered again by the listener queue. Clearing expiry restores normal publication rules. Existing announcements remain non-expiring by default.


## Multi-replica broadcaster ownership

Every broadcaster replica acquires a PostgreSQL session-level advisory lock for a station mount before it writes the shared playlist or starts FFmpeg. All mounts owned by one replica share one dedicated PostgreSQL session. A competing replica skips mounts it cannot acquire, so two FFmpeg processes cannot intentionally publish to the same station mount. Playlist changes and bounded FFmpeg restarts retain the existing lock.

The lock session is checked on every broadcaster poll. If PostgreSQL reports a broken or ended lock session, that replica stops all of its FFmpeg children before it attempts to acquire ownership again on a later poll. Normal shutdown stops child processes, releases the station locks and then closes the database pool.

Session advisory locks require a session-affine PostgreSQL connection. Do not route the broadcaster's `DATABASE_URL` through a transaction-pooling proxy such as PgBouncer transaction mode; use direct PostgreSQL access or session pooling. Docker Compose can run more than one broadcaster with `docker compose up --scale broadcaster=2 -d broadcaster`; only the replica that owns a station lock publishes its mount.


### FFmpeg termination and lock retention

A broadcaster releases a station advisory lock only after the corresponding FFmpeg child has emitted an exit/close event or its exit code/signal is otherwise confirmed. If SIGTERM and the bounded SIGKILL wait do not confirm termination, the worker retains the job and lock, reports the failure, and retries on a later poll instead of starting a replacement child or handing the mount to another local job. During container shutdown, the process exits non-zero if a child cannot be confirmed stopped; the container runtime then terminates the remaining process tree.


### PostgreSQL outage recovery

A lost PostgreSQL lock session invalidates every station lock held by that replica. The worker stops its local FFmpeg children and waits for the next bounded poll to reconnect, reacquire each mount lock and restart playout. With multiple replicas, only one can reacquire a given station lock; the others remain in standby. The Docker smoke suite exercises this path by stopping and restarting PostgreSQL while a live mount is active, then checking that the stream returns without duplicate ownership.


### FFmpeg progress watchdog

The broadcaster requests machine-readable FFmpeg progress on stdout every five seconds. A bounded parser keeps only known progress fields and caps its partial-line buffer; stderr remains reserved for diagnostic output. If no complete progress record arrives within the configured timeout, the worker stops that FFmpeg child and lets the existing bounded restart backoff recover the mount. The PostgreSQL station lock is retained until the child exit/close is confirmed, so a stalled process cannot be replaced by a second local publisher while it may still be alive.

Set `BROADCAST_PROGRESS_TIMEOUT_MS` to an integer from 15000 to 300000 milliseconds (default 45000 milliseconds, or 45 seconds). Values outside that range are clamped by the worker; non-numeric values fall back to 45000. Keep this comfortably above the five-second progress reporting period. Repeated watchdog restarts should be investigated through the broadcaster and Icecast logs, network health and host resource pressure rather than increasing the timeout without evidence.


## Rights invalidation and deadlines (development candidate)

The worker reads PostgreSQL DATE as canonical YYYY-MM-DD text (NULL stays
NULL; invalid, out-of-range and infinite dates are denied). The inclusive
license date ends at the next UTC midnight. When a playlist has any known
finite cutoff, its earliest cutoff becomes a non-extendable local deadline.
A separate bounded timer requests stop even while a catalog query is blocked
or fails. A successful catalog observation that removes, revokes or changes
any installed track's authority also retires that exact source before other
filesystem awaits. Contradictory duplicate authority is quarantined. A
new source requires a subsequent admitted catalog request, not a response
that was already in flight when authority was retired; unconfirmed child
termination retains the lock and retries independently.

The effective local clock does not move backward during an observed process
lifetime. This is a local worker safeguard, not a durable shared database
clock, receiver-side physical cutoff, proof of continuous sink ownership,
or guarantee of instantaneous silence at the boundary. Native PostgreSQL,
actual receiver/transport behavior, worker restarts and complete deployment
acceptance are not established by the local simulations. No real streams
or licensed music were used in the local tests. A database failure still
cannot establish new revocation information; previously known deadlines
and already observed adverse snapshots remain sticky.
