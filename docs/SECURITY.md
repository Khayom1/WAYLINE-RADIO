# Security baseline

- Passwords use Node.js scrypt with per-user random salts.
- Admin sessions are HMAC-signed and time-limited. Set a long random `JWT_SECRET` (32+ characters).
- Company membership is checked server-side on every admin request. The company ID supplied by the client is never treated as authorization.
- SQL values use parameterized queries; database schema changes use ordered, advisory-locked migrations.
- Login attempts are rate-limited in-process; use an edge/WAF rate limiter in multi-instance production.
- JSON request bodies and audio uploads have explicit size limits.
- Managed audio uploads are signature-checked, stored under generated private filenames and normalized by FFmpeg before the broadcaster can use them.
- RSS collection accepts credential-free HTTPS only, pins validated public DNS answers, rejects private/reserved addresses and redirects, and limits response size/time. Network egress filtering is still recommended.
- Browser responses include restrictive content/security headers. Keep the API behind Caddy or another correctly configured TLS reverse proxy.
- Only verified, unexpired tracks with explicit commercial and streaming permissions and a managed audio file are eligible. Human review of the actual license and its scope remains mandatory.
- Keep database backups, TLS termination, secret rotation, monitoring and incident response outside the application process.
- Do not expose database credentials, JWT secrets, Icecast source credentials, TTS API keys or media-server admin keys in frontend code.
- Do not expose PostgreSQL or the Icecast source/admin interface directly to the public internet.
- The broadcaster passes the Icecast source password as an FFmpeg protocol option rather than embedding it in the output URL, removes it from the child environment, and redacts it from FFmpeg diagnostics. Restrict access to the container process namespace and Docker exec because command-line options can be visible to same-namespace process inspection.

- Forwarded client addresses are ignored by default. Set `TRUST_PROXY_HOPS` only to the exact number of trusted reverse proxies; the bundled Caddy deployment uses one hop and the API host port is loopback-only.

- GitHub Actions runs Node.js 22/24 tests and a Docker broadcast smoke test; a separate CodeQL workflow applies the `security-extended` JavaScript/TypeScript query suite on main pushes, pull requests, and weekly scheduled scans.


## Company invitations

Invitation tokens contain 256 bits of random entropy. The database stores only a SHA-256 digest; tokens are single-use, expire after seven days, and can be revoked before acceptance. Existing accounts must verify their current password before a membership is added. New accounts must set a password of at least 12 characters. Company administrators can invite editors and viewers; only platform administrators can grant the company-admin role. Membership changes are company-scoped and the last company administrator cannot be demoted or removed. Invitation links are returned once by the API; operators are responsible for delivering them securely because no email provider is configured.
