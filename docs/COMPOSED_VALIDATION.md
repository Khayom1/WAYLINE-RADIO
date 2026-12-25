# Isolated draft integration evidence

The repository's normal CI checks individual pull requests. The composition
diagnostic additionally combines the exact current main testing prerequisite (already integrated) and
listener/control drafts with the broadcaster candidate in a disposable checkout.
The legacy analytics set retains the older exact listener and analytics drafts;
the current UI set instead combines the latest station-link and date-handling
drafts without the held analytics migration. Both sets are isolated.
All merges in this workflow are local to that runner; no branch, deployment,
release, approval, or database outside the job is modified.

The workflow logs the actual checkout and resulting tree, runs the full Node
unit and policy suite on versions 22 and 24, then checks advisory-lock loss against fresh disposable PostgreSQL 16. The legacy
analytics set additionally checks the exact analytics SQL against that fixture. It upgrades from the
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
physical mount fencing or a live broadcast. Native PostgreSQL execution has passed for the prior pinned diagnostic; the new
current-UI composition requires its own exact run. No physical receiver proof.

The atomic shell diagnostic also pins the latest current UI source graph, builds
separate content-addressed listener and admin bundles, and exercises selection-only
station fragments on the fixture. Its generated assets and service worker are not
production deployment artifacts.

The current UI pin includes the listener-only fixture repair for the extracted
language harness and the browser catalog defaults; it changes no listener
runtime source. The preceding current UI composition failed eight language
harness cases on both Node versions, while its atomic Chromium/HTTP diagnostic
passed. The revised pins require a fresh exact composition and browser run;
previous test results do not certify this new candidate.

The subsequent listener fixture-only pin updates two browser diagnostic source
hashes without changing the player or shell assets. The listener draft then
passed its exact standalone Node, Docker, security and Chromium diagnostics.
The previous composition also passed both Node versions, isolated PostgreSQL
and atomic browser tests. Fresh exact pin validation is required here; those
prior runs are not evidence for this revision.
