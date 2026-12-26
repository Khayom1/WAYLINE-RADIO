# WAYLINE worker

The collector fetches configured HTTPS RSS/Atom feeds and inserts new stories into the pending editorial queue. When a TTS provider is configured, it also turns approved, fully translated information and announcements into MP3 files, one per language. Files are written to `TTS_OUTPUT_DIR/<company>/<language>/`. Share/mount this directory into the corresponding AzuraCast station media folders and assign those folders to playlists. See [deployment guide](../../docs/DEPLOYMENT.md).


TTS jobs are claimed with database leases and processed through a bounded, fair queue. Information items and announcements are interleaved so a busy feed cannot starve announcements. Set `TTS_CONCURRENCY` to 1–3 (default 2) to control parallel provider requests per collector. Each job remains independently leased, retried with persistent backoff, and discarded if its source row changes while synthesis is in flight.
