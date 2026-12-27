# Station editing (development candidate)

Both station details and external stream configuration retain the original
selected company, session, role, view epoch and exact reviewed station row.
The existing server row_version optimistic-concurrency check is supplied for
both PATCH paths. Cancel, scope change, replaced row, invalid version, invalid
active-state answer or invalid URL prevents submission. A single in-flight
station edit blocks duplicate commands. The server remains responsible for
permission, URL and version validation. No automatic mutation retry, permission
expansion or stream probe.

HTTP 200 confirms saved settings only if the exact original station, company,
new canonical row version and all expected editable values agree. A subsequent
strict scoped read (HTTP 200, nonredirected, validated unique company rows)
updates the list; unknown, conflicting or unrefreshed saves leave a recovery
barrier and a later click is refresh-only until the current row matches a
verified read. An exact receipt for the old scope is recorded but does not
publish to the replacement UI. An unknown result does not prove no write.
Successful metadata storage is not audio playback. The offline demo keeps
stream and active-state aliases consistent and rejects local hostnames and
literal IPs; DNS reachability is not verified.

Synthetic Node fixtures and prospective disposable browser fixtures cover
scope ABA, viewer/foreign admission, row replacement, exact version/field
receipt, conflict, denied access, failed reload, cancellation and local edits.
The browser prepares DOM clicks with intercepted JSON responses for cancellation,
uncertain HTTP 202 and exact HTTP 200. Android/Chromium, real database
concurrency and playback acceptance remain separate.

## Scoped station observations

Full refresh, periodic station-only refresh, and post-mutation recovery now
share one monotonic client read identity, tied to the actual connection,
selected company, observed scope generation and role. The latest read only
can project verified station rows or process its authorization denial. A
retired in-flight poll does not suppress a new scope's poll. Station GET uses
HTTP 200, no-store and nonredirecting transport; exact company identity,
canonical row versions, unique IDs/slugs and required display/edit fields
are checked before the entire response can replace the current projection.
The legacy managed/external stream observation is not a playback check.

An unavailable or pending observation immediately removes actionable station
controls and cannot render old rows as current. A ready Viewer receives
read-only station controls, including after station-only polling. Other
datasets and local demonstration mode retain their existing behavior. The
client keeps the exact uncertain-mutation recovery marker; an ordinary read
cannot independently verify or clear it, and neither a contradicted submitted
version nor a contradicted confirmed receipt can become the current station
projection. No retry or new server mutation policy is introduced.

The Node fixtures exercise delayed full/poll order in both directions,
observed company ABA, delayed JSON, stale/current denial, malformed/foreign
and duplicate rows, strict HTTP status/redirect, pending controls, Viewer
render and receipt compatibility. The prepared native synthetic fixture
checks scoped station GET transport and an external URL's null live evidence.
These are local UI/source checks, not hosted native, PostgreSQL or playback
validation.

### Consistent station evidence across admin surfaces (local candidate)

Company cards, overview and station rows use the same scoped evidence
classification. Unknown/unselected company observations cannot be labelled
missing. A current empty result means station not configured; a disabled
configuration is not a claim that its receiver stopped. External addresses
are configured URLs, not checked playback. Managed mounts use the existing
server-reported/not-confirmed distinction, and local demo records cannot
claim live receiver evidence. Station edit/configure actions and relevant
status labels are localized for English, Russian and Tajik. Server/API
semantics, authorization and station mutation/recovery behavior are unchanged.
Synthetic DOM expectations do not establish actual broadcast or playback.

### Current rendered action admission

The delegated dashboard click handler rejects disconnected, disabled or
outside-document buttons before navigation and actions. A station edit
or stream configuration additionally requires the exact originating
button and containing row in the current station table, matching action
and station ID, plus the exact Stations presentation epoch throughout the explicit prompts and immediately before submission. If a
same-company, same-version render replaces that button or its row, or
the user leaves the Stations view (including leave/return ABA), the incomplete
proposal is discarded; review the new visible row and deliberately
start again. This does not alter the existing row/scope/version/role
checks or recovery barrier. Once a PATCH has been dispatched, its exact
connection and company receipt/refresh settlement still governs the
outcome; a subsequent DOM replacement alone cannot erase known success
or unlock an unresolved response. The prepared browser fixture uses
synthetic intercepted requests and actual DOM replacement during click
capture and during a prompt, hidden-page navigation and row reparenting. Browser/API/production validation remains
separate.
