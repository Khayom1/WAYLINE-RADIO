# Isolated draft integration evidence

The repository's normal CI checks individual pull requests. The composition
diagnostic additionally combines the exact current main testing prerequisite (already integrated) and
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
A passing run does not authorize or perform any main-branch merge. The isolated
composition keeps the current main README when the older control draft changes
it; any other merge conflict fails the job. Control scope/security review remains
independent of this diagnostic.

The lock-session-loss fixture precedes database migration. It uses a fresh
explicit loopback PostgreSQL database, one inert Node child (no FFmpeg or audio),
and only the exact identified fixture session. It verifies a competing advisory
lock is initially denied, lock loss, an unconfirmed first stop, a later positive
child exit and no local reconciliation during drain. A different replica can
acquire the advisory lock while the old child is still alive; the fixture
explicitly observes this boundary without starting a second output. It is not
physical mount fencing or a live broadcast. Native PostgreSQL execution of the
revised fixture is pending.
