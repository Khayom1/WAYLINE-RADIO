# WAYLINE worker

The collector fetches configured HTTPS RSS/Atom feeds and inserts new stories into the pending editorial queue. When a TTS provider is configured, it also turns approved, fully translated information and announcements into MP3 files, one per language. Files are written to `TTS_OUTPUT_DIR/<company>/<language>/`. Share/mount this directory into the corresponding AzuraCast station media folders and assign those folders to playlists. See [deployment guide](../../docs/DEPLOYMENT.md).


Atom 1.0 feeds and standalone entries support the standard namespace under default or arbitrary bound prefixes. Foreign extension entries and fields do not become articles. Valid empty feeds remain healthy; obvious HTML maintenance pages and malformed explicit Atom nesting are reported as collection errors. Existing byte and item limits remain in effect, and the explicit Atom parser also caps nesting at 256 elements. None of these parsing operations authorizes automatic publication.

TTS jobs are claimed with database leases and processed through a bounded, fair queue. Information items and announcements are interleaved so a busy feed cannot starve announcements. Set `TTS_CONCURRENCY` to 1–3 (default 2) to control parallel provider requests per collector. Each job remains independently leased, retried with persistent backoff, and discarded if its source row changes while synthesis is in flight.

## Rights-aware programming preview

The standalone queue preview module (`src/queue-preview.js`) plans track choices
from validated weekly-programming requests at explicitly supplied UTC start
instants. It does not start the broadcaster, produce audio, persist a schedule,
or report a planned track as playing. See [queue preview contract](../../docs/QUEUE_PREVIEW.md).

## Broadcaster lifecycle hardening (development candidate)

During known lock-session loss, the candidate drains all local children before
a new reconciliation, retries only unconfirmed stops, and never intentionally
exits its lock-owning parent before positive child-stop confirmation. A delayed
playlist publication cannot overwrite another launch's path. The heartbeat is
worker liveness, not proof of ownership, audio delivery or station availability.
Actual database-session loss may free an advisory lock while an older child
continues; this is local lifecycle protection, not physical cross-replica
fencing. Isolated inert-child tests have passed locally; revised PostgreSQL and
Docker acceptance is still pending, not a release or production availability
claim.
