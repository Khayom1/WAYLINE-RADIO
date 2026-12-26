# Exact current-source diagnostic

The fixture checks the actual narrow draft runtime with verified current
main and complete disjoint listener/operator changes. No server or proxy
patches are applied in the fixture. It preserves the actual existing main
tests and runs full standalone and composed Node suites; additional native
fixtures exercise standalone and composed exact static and catalog routing, interrupted offline
migration, and rollback. No real database, provider, private API, production
deployment, stream, or media is used.

The historical broad R3 draft's prior source, tests and diagnostics remain
in its preserved Git history (`564f18ae974776401f5ba0b66edccf3f300887d9`).
That work and its stale historical composition are not part of this narrow
runtime, and are not certified, skipped as passing, or silently merged.
