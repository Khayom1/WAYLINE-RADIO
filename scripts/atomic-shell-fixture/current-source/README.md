# Current-base integration diagnostic (review only)

This diagnostic-only draft verifies the already merged, default-off shell runtime
and the exact now-reconciled listener and control-center drafts on main
`c4a55893899d7ecea703cbf6c70097a20d2c437c`. The five changed paths are only
the diagnostic workflow and its preparation/manifest/documentation files.
It is not a product/runtime proposal and must not be merged into main.
The existing runtime and historic synthetic graphs are unchanged.
The archive remains pinned to the exact historical source, not proof of
deployed archive provenance.

The fixture copies all 27 listener and six control-center paths from the
current reviewed draft heads into a disposable source tree; every path and
blob is pinned, without overlapping changes or runtime patches. It preserves
all existing full Node, loopback router, mixed-fleet, link and Docker/Caddy
tests and also runs the actual browser inert-stale-entry and control-center
scope fixtures on the composed source. The historical executable legacy
player test fixture was replaced in the listener draft with a safe synthetic
marker; no CodeQL suppression or old executable fixture is used.
No real database, provider, private API, production deployment, stream, or
media is used beyond isolated CI synthetic router/container checks. No
production graph flags or permissions are enabled. Fresh results belong to
these exact pinned sources only, not any newer local work.

The historical broad R3 draft and the original narrow adoption evidence remain in
Git history. The separate later 297-leaf local candidate is not being tested here.
