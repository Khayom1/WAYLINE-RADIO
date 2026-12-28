# Offline rundown planner (simulation only)

This pure Node module is a foundation for the future WAYLINE programming
workflow, not a live broadcast feature. It has no route, timer, database,
network, file resolution, decoder, FFmpeg process or playback integration.
It is not imported by the live worker. Existing membership-based playlist
signature/shuffle and worker ownership remain unchanged.

## Contract

`planOfflineRundown(input)` takes a bounded, JSON-shaped already-authorized
operator snapshot, not an authentication token or public listener request. An eventual API must also bound request decoding and snapshot construction; this module does not cap upstream allocation:

- `scope`: canonical lowercase UUID `company_id`, lowercase station slug
  (1–80 characters), explicit booleans `company_active` and `station_active`.
  Optional matching camel-case aliases may not contradict these values.
- Explicit `as_of_ms`, `start_ms`, and exclusive `end_ms` in UTC epoch
  milliseconds. Start is not earlier than as-of; the nonempty window
  is at most 24 hours of elapsed time (not a calendar-day assumption).
- Exact opaque `schedule_revision` and `inventory_revision` strings, each
  1–128 canonical token characters; no assumed durable revision mechanism.
- Up to 512 inventory rows; every row must have the exact company UUID
  (and station scope if supplied), one unique canonical lowercase track UUID.
  Wrong scope, duplicate track IDs and duplicate declared managed-file paths
  among considered, well-formed active candidates fail the entire request.
  Distinct uploads cannot be proven to contain distinct recordings.
- The existing SQL title/artist/rights fields and a supplied integer
  `duration_ms` (1 second to 6 hours). No duration is inferred from
  bytes, labels or URLs. Current SQL has no duration column; all duration
  fixtures used here are synthetic. Production admission would require
  trusted measured managed-media duration tied to exact immutable
  content identity and revision.
- Optional `track_ids` is the exact unique ordered list of inventory
  track UUIDs. Unknown/duplicate IDs fail closed; an explicit empty list
  remains empty. If omitted, lexicographic UUID order is deterministic.
  Optional `max_entries` is 1–256 (default 256).
  Unknown top-level or scope fields are rejected rather than silently
  substituting defaults. SQL row fields not used by the planner are
  ignored; recognized conflicting metadata aliases are excluded.

The result is always `mode: "simulation-only"` plus scoped schedule and
inventory revisions, explicit UTC window, planned track IDs and half-open
intervals, stable selection and exclusion reason codes, a standby interval
for unfilled time if any, and a canonical SHA-256 plan-comparison fingerprint.
It never returns media paths, rights proofs, titles, artist strings, or
actual play events. The fingerprint is not an authorization capability,
not actual audio provenance and not the live membership signature. It
covers plan revisions, window, explicit order and normalized considered
facts; invalid candidates contribute only their ID and stable failure
reason. External authorization and exact ongoing revision checks are
still required.

## Selection and rights

Each admitted track is considered at most once in a single window; no
infinite rotation or automatic fallback to a different playlist. At each
prospective entry, the existing exact `canBroadcastTrack` policy must allow
both start and final included millisecond. Date-only expiry stays UTC
inclusive as in that policy; playing over the next UTC midnight beyond
expiry is not planned. This checks configured rights metadata, **not
legal certification**, current file existence, actual media duration or
future revocation. Strict activity, canonical scoped IDs, bounded
well-formed metadata and normalized managed path are additional planner
prerequisites. Missing/invalid values cannot be assumed safe.

Prefer the first remaining eligible configured track whose normalized artist
and title both differ from the previous *planned* entry. If none differ in
both respects, choose the first eligible track with explicit
`repeat_unavoidable`; never infer prior actual listening history.
Candidate set shrinks after each admission or irreversible exclusion
(window no longer fits, rights invalid at start/end, inactive, metadata or
duration invalid). Stop at window end/entry limit and emit standby for
remaining time rather than pretending that music plays. Exclusions are
scoped IDs for operator preview only.

## Operator/scheduler next contract

Current schema contains tracks, categories, rights, managed upload path,
MIME and byte count, but no playlist/schedule tables, station timezone or
track duration field. Historical unmerged operator draft [#11](https://github.com/Khayom1/WAYLINE-RADIO/pull/11)
already has the pure weekly preview in `apps/shared/weekly-programme.js`
(blob `26c91e3f186e95da38701de009c57706d3c0be9e`): it validates
company/station/category/revision, weekday/start minute/wall-clock duration,
then selects a requested category at an actual UTC instant. Reconcile that
draft rather than duplicate its validator. The existing preview naturally
shows both actual fold instants and no nonexistent gap instants; neither is
actual playback or authorization.

The future authenticated R2 form/server and R3 adapter must convert an
explicit, validated local occurrence into one exact exclusive UTC window
and exact ordered track UUIDs from that authorized category and revision.
Use immutable schedule identity and expected prior revision for edits,
verified tenant/station/actor and effective server role (viewer preview
read-only; authorized editor drafts). Preserve rule weekday/start
minute/duration and IANA timezone; expose actual calendar occurrence date,
resolved local start/end and offsets/timezone-data provenance. For any
future operational occurrence, reject mismatched weekday/date, nonexistent
boundary, and ambiguous fall-back boundary unless an authorized editor
explicitly resolves its valid earlier/later offset. Keep both instants
visible in the preview without implicitly enqueueing twice. Reject overlap
and stale edits; no implicit time shift, device timezone or activation.
Reject elapsed windows over 24h: a 25h fall-back day is not a 24h interval.

Actual media duration would need a trusted measurement with exact
managed-file/content fingerprint, measured duration, probe/version,
timestamp and inventory revision. A later execution path must revalidate
scope/rights/ownership immediately before each actual entry, expose planned
versus measured-on-air events separately, and prove safe recovery. Nothing
here activates a graph, creates a schedule in a DB, uploads audio, or
authorizes playback.

## Verification

`node --test tests/offline-rundown-plan.test.mjs`

The current pure suite checks scope mismatch/aliases, deterministic
configuration signatures, invalid durations/metadata, duplicate IDs/file
declarations, repeat avoidance, standby and UTC expiry boundaries. One
test uses 1,000 fixed seeded cases with an independent sequential
eligibility/order oracle: 1,604 planned entries, 755 standby windows and
9,275 exclusions; actual policy at start/end and no repeated track tested
without media or network. The maximum 512-candidate/256-entry fixture
is bounded and terminates; local time is host-engine only, not a
performance or receiver claim. Any future implementation needs actual
server, operator, revision, managed media and native integration gates.
