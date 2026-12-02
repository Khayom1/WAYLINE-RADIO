# Deployment and radio-engine setup

## Included production stack

The Docker Compose stack contains:
- PostgreSQL 16 for persistent company, user, station, track and publishing data;
- the WAYLINE API and mobile-first listener/admin web applications;
- Icecast 2 as the streaming server;
- an FFmpeg broadcaster that builds a continuous loop from each company's rights-cleared, uploaded MP3 library;
- a collector for HTTPS RSS/Atom feeds and optional text-to-speech generation;
- Caddy as the public HTTPS reverse proxy.

The built-in broadcaster currently plays music tracks only. It does not yet insert generated information or announcement audio into the music playlist. Those generated files are stored separately for editorial/AutoDJ workflows. Do not describe TTS announcements as live until an actual playout integration has been configured and tested.

## First deployment

1. Use a Linux host with Docker Engine and the Docker Compose plugin. A stable public IP and a domain name are required for public HTTPS.
2. Copy `.env.example` to `.env`. Set a real `PUBLIC_DOMAIN`, unique strong PostgreSQL and Icecast passwords, and a random `JWT_SECRET` of at least 32 characters. Set `POSTGRES_PASSWORD` and the password portion of `DATABASE_URL` to the same value; the sample file uses the same placeholder for both. For a managed PostgreSQL service that requires TLS, uncomment `PGSSLMODE=require`. Keep `TRUST_PROXY_HOPS=1` for the bundled Caddy proxy; change it only when the trusted proxy topology changes and every trusted hop overwrites `X-Forwarded-For`. Use long random hexadecimal passwords for Icecast; the bundled entrypoint deliberately restricts password characters.
3. Keep `.env` private and outside Git. Restrict SSH and firewall access; do not expose PostgreSQL or the Icecast source/admin interface directly to the public internet.
4. Start the stack with `docker compose up -d --build`, then check `docker compose ps` and `docker compose logs --tail=100 api icecast broadcaster collector caddy`.
5. Create the first platform administrator with `docker compose exec api node scripts/create-admin.mjs`. Use a unique email and a strong password. The interactive password prompt is masked. For non-interactive provisioning, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the protected environment.
6. Sign in at `https://YOUR_DOMAIN/admin`. Select a company, create a track record, upload an audio file, and complete the rights metadata. The broadcaster accepts only normalized managed MP3 uploads whose rights flags, proof URL and expiry pass the policy checks.
7. Open the listener at `https://YOUR_DOMAIN/`. Confirm the station reports live, then play it from a separate device/network. Check the stream again after restarting the stack.

## Audio rights

A track is blocked unless the rights holder, license type, HTTPS proof URL, commercial permission, internet-streaming permission and verification flag are present. A valid upload is also required. The system checks recorded metadata; it cannot independently determine whether a license document is authentic, covers the relevant territory, or authorizes the intended use. Obtain and retain written permission where needed.

## Optional external streaming / AutoDJ

A station may instead point to an externally managed public HTTPS stream such as an AzuraCast station. URLs with embedded credentials and literal private/reserved IP hosts are rejected. The listener browser connects directly to that external stream; the API does not proxy or pin its DNS. Verify the domain and its DNS answers before configuring it. The external streaming service then owns its playlists and playout schedule. Never put provider API keys in browser JavaScript.

## RSS and TTS

The collector accepts credential-free HTTPS feed URLs, resolves and pins public DNS answers, rejects private/reserved addresses, blocks redirects and caps response size. Network-level outbound firewall/egress filtering is still recommended.

TTS is optional. Configure `TTS_API_URL`, `TTS_API_KEY`, `TTS_MODEL` and the three voice variables. Generated files are written under `TTS_OUTPUT_DIR` in company/language folders; the Compose API and collector share the `wayline_tts` volume, allowing due public announcements to play in the listener app. They are not automatically included in the bundled FFmpeg music stream. A production operator must review translations, pronunciation and the target playout workflow before using generated audio.

## Secret isolation

Docker Compose reads `.env` for variable interpolation but does not inject the entire file into application containers. The API receives its JWT and database credentials; the collector receives its TTS provider key and database credentials; the broadcaster receives its Icecast source and database credentials; only Icecast receives its administrator password. This prevents a compromise of one application container from automatically exposing unrelated service secrets. Do not reintroduce a whole-file `env_file` on these services.

## Operations

- The API, broadcaster and collector run with read-only root filesystems, all Linux capabilities dropped and `no-new-privileges`; their writable paths are limited to the required media/TTS volumes and declared tmpfs mounts. The API reads `wayline_tts` and the broadcaster reads `wayline_media` through read-only mounts.
- Back up PostgreSQL and the `wayline_media` and `wayline_tts` volumes. Test restore procedures, not only backup creation.
- Monitor API, collector, broadcaster, Icecast and Caddy logs. The API, collector and broadcaster have explicit Docker shutdown grace periods so long-lived streams, in-flight feed/TTS work and FFmpeg child processes can close cleanly.
- Check disk space, CPU, memory, TLS certificate renewal and stream availability. `/api/v1/health` exposes collector and broadcaster heartbeats; a worker is healthy only while its database heartbeat is no older than 90 seconds. `workers_ready` is diagnostic and does not make API startup depend on workers.
- Keep Node.js, PostgreSQL, Icecast, FFmpeg and Docker images patched.
- Test public streams over mobile data and Wi-Fi after every deployment.
- Review source-feed terms and music permissions before use.
- Keep the API host and database private behind the reverse proxy. The Compose API port binds to loopback by default.
- The Compose file's default `PUBLIC_DOMAIN=localhost` is for local testing only; configure a real domain before public launch.

## Validation

Run `npm run check` and `npm test` before deployment. The CI workflow also builds the Docker stack, creates a synthetic licensed test track, uploads it and verifies that the managed Icecast endpoint returns audio. A passing CI smoke test proves the synthetic test path, not legal clearance or production uptime for real music.
