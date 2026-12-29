# WAYLINE RADIO

**Multilingual, multi-company internet radio for trucking and logistics teams.**

WAYLINE RADIO is designed around separate company stations (starting with CNU Radio and ETL Radio), a listener-friendly installable web app, a central control panel, an RSS information intake pipeline, and documented music-rights checks.

> **Control-center validation:** Membership-management startup, account and company scope, sign-in cancellation, manual invitation-link copying, and file selection are guarded against stale results. License dates and device-local announcement scheduling reject invalid or ambiguous dates and stale records. The rights display accepts canonical date-only or exact UTC-midnight serialization; it does not certify a legal license or server timezone parity.

The [reviewed control-center follow-on](https://github.com/Khayom1/WAYLINE-RADIO/pull/16) distinguishes HTTP reachability, worker-heartbeat freshness and unverified public playback for the current connection and company. Rights-list reasons and related actions are presented in English, Russian and Tajik without changing eligibility predicates, company filters or server authorization. An audio path in metadata is not proof that a file exists, a license is valid or playback occurred. See [control-center evidence](docs/CONTROL_CENTER_EVIDENCE.md).

The [December 28 operator update](https://github.com/Khayom1/WAYLINE-RADIO/pull/21) separates an exact mutation receipt from a confirmed refreshed record. Station and track edits, managed-audio uploads and archive actions require the current scoped record and explicit review; an uncertain outcome is not reported as saved or automatically retried. Announcement approval exposes all three language versions, priority, schedule and expiry before deliberate confirmation. Team controls identify the relevant member or invitation by the already displayed email address in their localized accessible names, without changing visible labels, role restrictions or server authorization. See [station editing](docs/STATION_EDIT.md) and [announcement review](docs/ANNOUNCEMENT_APPROVAL.md).

The [December 28 follow-up](https://github.com/Khayom1/WAYLINE-RADIO/pull/25) identifies audit events with a missing, empty or whitespace-only actor email as **Actor unavailable** in the selected interface language rather than attributing them to the system. A supplied nonblank actor email remains visible as recorded; action codes and authorization are unchanged.

On compact control-center screens, the [December 29 layout update (PR #37)](https://github.com/Khayom1/WAYLINE-RADIO/pull/37) keeps the existing connection-mode label visible when the navigation drawer is closed, without changing authorization or connection state.

## Listener experience and recovery

The [merged listener update](https://github.com/Khayom1/WAYLINE-RADIO/pull/10) keeps station selection separate from playback. The station catalog supports multilingual search and browser-local favorites, with distinct loading, empty, demo, stale and unavailable states. Play starts an explicit request; Pause can cancel a pending request. Transient connection failures can retry, while browser-denied or unsupported media stops automatic retries until another deliberate Play. Preparing, reconnecting and confirmed playback are distinguished in English, Russian and Tajik. When the browser reports an audio decoding error, the listener distinguishes it from a lost connection while that error is current; the existing retry and explicit playback controls are unchanged.

The [December 28 listener update](https://github.com/Khayom1/WAYLINE-RADIO/pull/21) adds explicit **Open player** and **Back to stations** controls so selecting or returning to a station does not start audio. An ordinary catalog refresh rejects structurally malformed records before replacing the last valid catalog; retained records are marked stale rather than represented as current. A successfully received empty catalog is a separate state. Linked-station entry still requires current identity verification and does not use stale or demo data as proof of a valid link.

The [December 28 follow-up](https://github.com/Khayom1/WAYLINE-RADIO/pull/25) keeps the tab-only favorites-storage warning visible alongside a subsequent action warning, including a rejected addition at the existing 100-favorites limit. The localized messages preserve the distinction between session-only changes and successfully saved browser-local favorites. A post-write readback also distinguishes unconfirmed persistence: the current tab retains its list without retrying, and another tab or later visit may show different favorites. This is not an atomic cross-tab synchronization guarantee.

The listener entry uses Subresource Integrity and a shell-version mismatch guard. Public station links are selection-only: a fresh, compatible, online catalog must verify a unique company/station identity before a read-only link is revealed for manual copying. Unavailable, ambiguous or stale evidence revokes link display; opening a link never starts audio. The default-off immutable shell rollout remains separate. See [listener catalog and safety details](docs/listener-catalog.md).

The December 29 listener updates ([PR #35](https://github.com/Khayom1/WAYLINE-RADIO/pull/35), [#36](https://github.com/Khayom1/WAYLINE-RADIO/pull/36), [#38](https://github.com/Khayom1/WAYLINE-RADIO/pull/38), [#39](https://github.com/Khayom1/WAYLINE-RADIO/pull/39), [#40](https://github.com/Khayom1/WAYLINE-RADIO/pull/40) and [#41](https://github.com/Khayom1/WAYLINE-RADIO/pull/41)) preserve the first complete Unicode code point in decorative station symbols and full accessible station names without decorative glyphs, localize the language selector's accessible name, and let long selected station names wrap on compact screens. A localized listener notice explains connection-statistic and browser-local preference limits. An unchanged, nonblank catalog search can reuse its filter projection if card markup is unchanged and no intervening status update occurred; this is a reduction in repeated work, not a measured device-speed claim. These changes do not start audio, alter media storage or establish screen-reader or physical-device behavior.

## Product capabilities in this repository

- Three interface/content languages: Tajik (`tg`), Russian (`ru`) and English (`en`).
- Public station directory and live audio playback through the integrated Icecast/FFmpeg broadcast engine.
- Private managed audio uploads, per-company playlists and same-origin HTTPS stream endpoints.
- Automatic HTTPS reverse proxy and versioned PostgreSQL migrations.
- PostgreSQL data model for companies, memberships, stations, categories, tracks, music rights, RSS sources, information items, announcements and audit events.
- Node.js API with signed sessions, scrypt password hashing, parameterized SQL and server-side company-membership checks.
- RSS/Atom collector. New stories enter a review queue; they are not automatically broadcast.
- Rights gate: music is not broadcast-eligible until a reviewer records the license, proof, commercial permission, streaming permission and valid term.
- Docker Compose deployment for API, PostgreSQL, Icecast, FFmpeg broadcaster, collector and Caddy HTTPS proxy.
- PWA manifest and service worker for installable mobile web access.
- Optional immutable listener and operator shell packaging with digest-verified assets, exact revision paths and a default-off migration gate. See [shell migration](docs/SHELL_GRAPH_MIGRATION.md); production activation requires separate archive and rollout verification.
- Optional multilingual TTS announcement playback in the listener PWA, with per-session deduplication, local music ducking and an opt-out saved in browser storage when available. If the saved preference cannot be restored, the listener warns that auto-play is on for the current visit; if a change cannot be saved, it warns to check the setting after reopening. Direct Icecast streams remain music-only. Browser Media Session playback intent can update independently when the platform rejects metadata; supported accessory controls remain browser-dependent.
- Company-scoped stream-connection analytics with estimated active connections, rolling 7/14/30-day summaries, UTC calendar-day trends and formula-safe CSV export.
- Offline rundown planning module for bounded, deterministic simulation only; it is not connected to the broadcaster or operator UI.

## Run locally with Docker

1. Copy `.env.example` to `.env`.
2. Set unique random hexadecimal values for `POSTGRES_PASSWORD`, `JWT_SECRET`, `ICECAST_SOURCE_PASSWORD` and `ICECAST_ADMIN_PASSWORD`; use `openssl rand -hex 32` for 32 random bytes per secret; `openssl rand -hex 48` is also suitable for `JWT_SECRET`.
3. Set `PUBLIC_DOMAIN` to the real public hostname whose DNS points to the Linux host. `localhost` is only for local testing.
4. Allow inbound TCP ports 80 and 443 (and UDP 443 for HTTP/3). Do not expose PostgreSQL 5432 or Icecast 8000.
5. Run `docker compose up --build -d`; check with `docker compose ps` and `docker compose logs -f api icecast broadcaster`.
6. Create the first administrator from a shell with access to the running database:

```bash
docker compose exec api npm run create-admin
```

7. Open `https://YOUR_DOMAIN/` for the listener and `https://YOUR_DOMAIN/admin` for the control center. Select **Connect API** and sign in using the administrator credentials. Caddy requests and renews the public TLS certificate when DNS and firewall configuration are correct. The code includes an isolated local demo mode; see the control-center validation status above.

## Mobile / Termux development

Requires Node.js 22+ and PostgreSQL. Install dependencies with `npm install`, set `DATABASE_URL` and `JWT_SECRET`, then run `npm start`. The database can be hosted remotely; the phone does not need to run PostgreSQL locally.

## RSS collection

Create an RSS/Atom source through `POST /api/v1/admin/sources`. The collector runs every five minutes by default. It only accepts HTTPS feeds, limits response size and time, and places newly discovered content into the pending review queue. Translate the approved story into all required languages before scheduling it.

## Live radio streaming

The repository now includes Icecast, an FFmpeg broadcaster worker, private audio storage and a same-origin stream proxy. Each active station receives its own mount using its station slug. Before uploading a track, verify your deployed administration panel and the recording's rights. The broadcaster polls every 15 seconds and only sends active tracks whose rights metadata passes the server-side policy and whose managed audio file exists. Supported formats are MP3, M4A, AAC, WAV, FLAC, OGG and WebM, with a 30 MB upload limit. External audio URLs are not fetched or relayed by the integrated broadcaster. The browser can attempt playback of an explicitly selected, configured external stream URL, but configuration alone does not establish availability.

Managed stations use the same-origin `/stream/STATION-SLUG` proxy, so Icecast port 8000 does not need to be exposed publicly. The repository defaults to a 128 kbps MP3 broadcast setting (`BROADCAST_BITRATE=128k`), which can be changed in deployment. At that rate, uninterrupted audio payload alone is approximately **57.6 MB per hour** (decimal); protocol overhead, retries, catalog traffic, announcements and deployment configuration affect actual data use. External stream bitrates are unknown. This is an estimate, not a measured handset result. Caddy handles HTTPS. Follow [the broadcasting runbook](docs/BROADCASTING.md) and set `PUBLIC_DOMAIN` to a real DNS name before deploying to the internet. The initial seeded stations are `cnu-radio` and `etl-radio`.

## Offline rundown planning (simulation only)

The [offline rundown planner](docs/OFFLINE_RUNDOWN_PLAN.md), merged in [PR #18](https://github.com/Khayom1/WAYLINE-RADIO/pull/18), accepts an already-authorized, scoped inventory and an explicit UTC window of up to 24 elapsed hours. It produces a deterministic review-only plan for up to 512 candidate tracks and 256 entries, checks configured rights metadata at each planned entry's start and last included millisecond, prefers avoiding adjacent artist and title repeats when feasible, and identifies unfilled time as standby. It exposes stable selection and exclusion reasons, not actual play events.

The module is not imported by the live worker and has no scheduling route, database writes, media access, decoder or playback integration. It cannot certify a recording's legal rights or actual duration. A production scheduling feature would require separate authorized operator and revision controls, trusted measured durations, current rights revalidation and real execution evidence.

## Interpreting listener analytics

The stream endpoint records successful upstream HTTP connections without verifying that audio payload was forwarded. A connection is not a unique listener, a confirmed audible playback, or a verified person. Active counts are estimates based on connection state. Summary periods use rolling windows; daily trends use UTC calendar dates, and a completed session's duration is attributed to its start date. These different time boundaries can produce different totals near midnight.

## Deployment boundaries

This repository provides the software and Docker deployment files, not a hosted radio service. A real public broadcast still requires a Linux server with Docker Compose, a domain and working DNS, reachable ports 80/443, valid secrets, audio content and legally sufficient rights for each recording and territory. No music catalog or music rights are supplied. Operators remain responsible for license verification, backups, server monitoring and compliance with local rules. RSS stories and announcements remain review content. When TTS is configured, the listener PWA can automatically play due announcement audio after a listener starts the radio, using the selected language and ducking the music locally. This overlay is browser-side: direct Icecast clients and external stream apps still receive the music-only source. Voice synthesis requires a separately configured TTS provider key.

## License

The software is released under the MIT License. That software license does not grant rights to any music, recordings, news feeds, logos or other third-party content. See [LICENSE-MUSIC.md](LICENSE-MUSIC.md).

## Maintainer

Project: [Khayom1/WAYLINE-RADIO](https://github.com/Khayom1/WAYLINE-RADIO)

## Access control

Company permissions are resolved from the selected company's membership, not only from a user's global account role. A viewer membership is read-only even if the same account has elevated access elsewhere. Platform administrators retain platform-wide company access.

## Public API

- `GET /api/v1/health` — database-backed health check.
- `GET /api/v1/public/stations` — active public stations.
- `GET /api/v1/public/stations/:slug` — one active station.
- `GET /api/v1/public/announcements` — approved, scheduled and published announcements whose scheduled time has arrived, including publication/schedule timestamps and available TTS languages.
- `POST /api/v1/auth/login` — sign in and receive a signed session.
- `GET /api/v1/admin/analytics?days=7` — company-scoped stream-connection analytics (rolling 1–30 days and UTC daily trends).
- `/api/v1/admin/*` — authenticated company-scoped administration.

## Validation

- **Shell integration:** The December 26 [shell integration](https://github.com/Khayom1/WAYLINE-RADIO/pull/12) passed 488/488 Node tests on Node 22 and 24, CodeQL, 49 isolated Chromium assertions and 452 Docker/Caddy HTTP assertions plus seven invalid-startup refusals.
- **Control-center follow-on:** The reviewed [exact source](https://github.com/Khayom1/WAYLINE-RADIO/tree/623954ae5842db9f5012e3e422c8f2fa554170c5) passed [CI](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/51991603965) with 499/499 Node tests on both Node 22 and 24, plus isolated Docker checks; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/51991603974) and [Chromium acceptance](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/51991604019) also passed. The browser fixture exercised scoped health and multilingual rights presentation using synthetic data, with no actual operator API requests, file uploads, media or writes.
- **Listener and control-center integration:** The exact [merged #10 source](https://github.com/Khayom1/WAYLINE-RADIO/pull/10) on the updated main base passed [CI](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52150086491) with 598/598 Node tests on both Node 22 and 24, plus isolated Docker checks; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52150086729) and [Chromium acceptance](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52150086501) also passed. The Chromium job recorded 106 passing fixture assertions, including synthetic catalog, transport-cancellation, announcement display, mismatched-shell and selection-link checks. It made no real media requests.
- **December 28 listener and operator update:** Exact [PR #21](https://github.com/Khayom1/WAYLINE-RADIO/pull/21) source passed [CI](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52246058957) with 871 Node tests, Node 22/24 and isolated Docker validation; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52246058996), [listener Chromium](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52246058974) (275 checks) and [operator Chromium](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52246059001) (263 checks) also passed. The 538 browser checks used synthetic catalog and administrative data and did not exercise actual accounts, audio uploads or public streams.
- **December 28 offline rundown module:** [PR #18](https://github.com/Khayom1/WAYLINE-RADIO/pull/18) was tested against the merged #21 base. [CI](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52275039503) passed 882/882 Node tests on Node 22, with Node 24 and isolated Docker validation successful; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52275039367) passed. The planner suite includes 1,000 deterministic seeded cases using synthetic metadata and supplied durations. These are exact pull-request results. On the subsequent main push of the same source tree, [CI](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52275399821) passed the Node 22 and Node 24 jobs, but the Docker job stopped before its smoke assertions when the runner could not bind host port 443 for Caddy. [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52275399904) passed. The CI-only [PR #23](https://github.com/Khayom1/WAYLINE-RADIO/pull/23) subsequently isolated Caddy's disposable host-port bindings to ephemeral loopback ports without changing the production Compose configuration or smoke-test assertions. The [corrected main push](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52293217556) at commit `cd3038f5` passed 882/882 Node tests on both Node 22 and 24 and the complete isolated Docker smoke fixture, including Caddy startup, synthetic streaming, replica ownership and PostgreSQL-loss recovery; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52293217614) also passed.
- **December 28 favorites and audit clarity:** Exact [PR #25](https://github.com/Khayom1/WAYLINE-RADIO/pull/25) passed [CI](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52297144324) with 884/884 Node tests on Node 22 and 24 and isolated Docker validation, plus [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52297144339). [Listener Chromium](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52297144307) passed 281 synthetic checks and [operator Chromium](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52297144318) passed 267, including localized favorites warnings and audit actor presentation. The [main push at `b17f53e9`](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52298537776) independently passed 884/884 Node tests on each version and the Docker smoke fixture, including Caddy startup, synthetic streaming, replica ownership and PostgreSQL-loss recovery; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52298537933) passed. These fixtures do not establish public playback, physical-device or actual account behavior.
- **December 29 listener and compact control-center improvements:** [PRs #35–#41](https://github.com/Khayom1/WAYLINE-RADIO/pulls?q=is%3Apr+is%3Amerged) passed their exact-head ordinary CI and CodeQL workflows and the relevant isolated Chromium listener or operator fixtures before merge. The current [main CI at `dbccd218`](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52458652933) independently passed Node 22, Node 24 and disposable Docker validation; [CodeQL](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/52458652919) also passed. The browser checks are synthetic, media-free fixture evidence; they do not certify a physical device, screen reader or production stream.
- **Historical composition evidence:** The separate [diagnostic-only fixture](https://github.com/Khayom1/WAYLINE-RADIO/pull/17) passed 600 Node tests with additional test adapters. Its diagnostic workflow changes were not merged and its checks are not a production rollout.

These results are source and isolated-fixture evidence, not a deployed release, legal rights certification, physical-device validation, public playback or production migration.

Run syntax and policy tests locally:

```sh
npm install
npm run check
npm test
```

Android-only contributors can follow [the Termux testing guide](docs/TERMUX-TESTING.md). See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before submitting changes.

## Project authorship

Maintainer and original project author: **Khayom Abdurahmonov**. The software is MIT-licensed; music, recordings, logos, news feeds and other third-party materials remain subject to their own rights and licenses.


### Team access

The API implements company-scoped member management and seven-day single-use invitation links; the control-center validation status applies to the browser workflow. Invitation delivery is manual: the control center presents the current scoped generated link for deliberate copying, rather than automatically writing it to the clipboard. Send it only through a trusted channel.
