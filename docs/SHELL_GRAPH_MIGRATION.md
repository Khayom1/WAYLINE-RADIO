# Immutable listener and operator shell

**Status:** merged source, disabled by default. No production
deployment, alias activation, receiver ownership, live broadcast, or client
migration is authorized or demonstrated by these changes. The migration does not change broadcaster, database, authentication, analytics or media logic outside the reviewed shell routing and catalog response. This candidate intentionally excludes the broader R3
receiver, queue and broadcaster proposal. Its full source and previous
diagnostics remain available in Git history at
`564f18ae974776401f5ba0b66edccf3f300887d9`; none of that broad work is marked
verified or merged as a result of narrowing the draft.

## What changes

A build produces ten immutable, allowlisted shell assets bound as one graph:
HTML, CSS, JavaScript modules, manifest and favicon. Qualified paths include
a content-derived revision. Entry scripts/styles use SRI and the generated
worker verifies exact SHA-256, response URL, status and MIME before serving
a complete generation. The graph replaces external font loading with system
fonts; it excludes APIs, credentials, invitations, audio, and streaming.
Existing static routes and the existing v4 worker remain the default when
no graph configuration is supplied. The Docker image contains a separately
built `/app-shell-graph` package. Caddy defers its existing security header
assignments until after upstream response headers, to avoid duplicate
nosniff and referrer-policy fields without changing their values.

The loader validates the graph's shape, allowlisted paths, file/worker hashes
and recomputed content identity. Unknown revisions/paths return 404 rather
than substituting another generation. Active plus up to three retained
packages are allowed; aggregate served snapshot is capped at 32 MiB, each
asset at 2 MiB, manifest at 16 KiB, and worker at 128 KiB. These are not a
claim about total process memory. The browser verifies bounded accumulated
asset bytes and exact completion markers, resumes interrupted installation
and never serves corrupt/incomplete graph assets. It does not skip waiting,
claim existing clients or delete previous caches.

## Configuration and migration gates

The graph requires an independently pinned read-only archive of the exact
deployed v4 shell; neither the current repository nor a new image proves
what bytes were deployed previously. Archive manifest is `legacy.json`
containing schema 1 and exact SHA-256 for the same ten unqualified shell
paths. Archive and graph mounts must be trusted and operator-controlled.

| Configuration | Meaning |
| --- | --- |
| `WAYLINE_SHELL_GRAPH_DIR` | Active validated package directory |
| `WAYLINE_SHELL_LEGACY_DIR` | Independently verified legacy archive |
| `WAYLINE_SHELL_LEGACY_SHA256` | Exact manifest-byte SHA-256 from trusted configuration |
| `WAYLINE_SHELL_RETAINED_DIRS` | JSON array of up to three absolute retained package directories |
| `WAYLINE_SHELL_ALIASES` | Disabled by default; separate explicit activation |
| `WAYLINE_SHELL_ALIAS_REVISION` | Exact active graph revision; required only for alias activation |
| `WAYLINE_STATION_LINK_REVISION` | Separate exact opt-in for a reviewed selection-compatible listener |

Staging serves the worker and qualified packages while unqualified legacy
HTML and dependency requests remain archive-bound. Alias activation and
station-link opt-in require exact current revision pins. Invitation entry
config.js must match the archived config byte-for-byte or startup fails.
The public catalog header is absent by default, during staging, or when
the selected listener is not explicitly opted in. It is emitted only on
successful serialized public station catalog JSON and binds a reviewed
listener compatibility set. The current main listener is not the reviewed
qualified-link listener; new listener assets need a new reviewed compatibility
set, never an arbitrary opt-in. Root or unqualified station links are not
advertised.

Before any real enablement, prove the deployed archive's provenance and
alias bytes, availability of every required qualified asset at every replica,
consistent worker and alias phases, old-client behavior, explicit rollback
and bounded retirement. A mixed fleet can serve correct immutable assets and
still be unsafe if worker, alias, or catalog capability advertisement
differs. Old clients may refuse foreign revision paths; permanent link
availability is not promised. Real devices, load balancer transitions,
storage limits, and receiver authority are not proven by synthetic fixtures.
Do not apply rollout flags to production without separate authorization.

## Evidence and repeatable tests

The preceding exact diagnostic candidate tested current main
`1397cc69836800e3905c83e806c0c320f12bd140` with reviewed listener
`97bcb8e03e67ea09535f91da288c6c8dc61da069` and operator
`a76ffd0288f51a6383597275de04294e9a6f8fc3`. Its [native Chromium job](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/51880973616/job/160399986083)
logged 49 assertions; its [Docker/Caddy job](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/51880973616/job/160399986374)
passed 452 actual HTTP checks and seven invalid startup cases. The prior
historical broad composition was not green. Those results validate the exact
isolated diagnostic, not an actual merge of that broad branch.

The merged narrow source installs those same reviewed graph-only runtime bytes.
The current-source diagnostic archives the actual narrow candidate, verifies
all changes and exact source pins, composes all disjoint changes from the
two pinned listener/operator drafts, and runs the complete standalone and
combined Node suites, a standalone API routing check without either dependent draft,
and real disposable composed API/Chromium and Docker/Caddy
fixtures independently. No runtime overlay patches or simulated production
server are used. The exact December 26 merged source passed [488 standalone and 600 composed Node tests, 49 Chromium checks, and 452 Docker/Caddy HTTP checks plus seven invalid-startup refusals](https://github.com/Khayom1/WAYLINE-RADIO/actions/runs/51886719957). The composed listener/operator drafts are not themselves merged by this change.
The API's synthetic database adapter is deny-by-default except one
explicit public catalog query fixture. It is not a PostgreSQL integration
test or permission to broadcast. The root unit tests include an internally
valid but unreviewed listener whose opt-in must be rejected.

Build and test locally without real media or production configuration:

```sh
node scripts/build-shell-graph.mjs apps/web /path/to/new-shell-graph
npm run check
npm test
```
