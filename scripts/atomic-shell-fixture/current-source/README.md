# Pinned shell migration diagnostics

These disposable tests exercise the existing reviewed immutable shell proposal
on exact published main, listener and operator draft inputs. The overlay is
applied only to an isolated archive; it does not change the R3 draft's actual
server, reverse proxy, broadcaster, dependencies, deployment or database. A successful
diagnostic is evidence for this exact graph candidate, not approval of the
existing broad R3 draft, a live receiver, production availability, archive
provenance, real-world load-balancer migration, or device compatibility.

The matrix uses an actual local API with synthetic deny-by-default SQL adapters,
native Chromium through an isolated HTTP proxy, and a separate local Docker /
Caddy routing fixture. It exercises four deterministic graph revisions,
staging and rollback, old and new client lifecycles, incorrect bytes, explicit
qualified-link capability and fail-closed offline behavior. No external service,
private API, real media, release, deployment or production credential is used.

The exact main reverse-proxy configuration produced duplicate response security
headers during native testing. The isolated overlay now defers the existing
security header assignments until after upstream response headers are written;
this retains the intended values without duplicate fields. No production Caddy
configuration is changed by the diagnostic.
