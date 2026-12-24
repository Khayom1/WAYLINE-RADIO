# Isolated draft integration evidence

The repository's normal CI checks individual pull requests. The composition
diagnostic additionally combines the exact pinned testing prerequisite and
listener/control drafts with the broadcaster candidate in a disposable checkout.
All merges in this workflow are local to that runner; no branch, deployment,
release, approval, or database outside the job is modified.

The workflow logs the actual checkout and resulting tree, runs the full Node
unit and policy suite on versions 22 and 24, then checks the exact analytics SQL
against a fresh disposable PostgreSQL 16 fixture. It upgrades from the
pre-measurement schema with a synthetic legacy row, preserves that row, verifies
the new measurement-kind constraint and migration checksums, inserts synthetic
forwarding-started records, validates aggregate partition and duration, stale
active exclusion, UTC daily rows and company isolation. The fixture ignores
production connection environment variables and refuses a nonempty database.
No real station, audio, external provider or broadcaster is started.

The pins describe the tested candidate only. Changed draft tips require a new
composition and evidence. Separate real-browser checks and the existing
isolated Docker recovery smoke are still required for their respective scopes.
A passing run does not authorize or perform any main-branch merge.
