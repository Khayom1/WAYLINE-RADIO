# Weekly radio programming — validated preview contract

## Product direction

Professional radio automation systems use a schedule and explainable queue decisions. WAYLINE's programming milestone starts with a deterministic, tenant-scoped weekly plan that both the future administrator rundown and future rights-aware scheduler can consume. This is a pure, tested foundation: it does **not** enable a schedule editor, persist a schedule, change the current broadcaster, authorize media, or publish audio.

## Contract

The current schema gives stations and categories an explicit `company_id`, with tracks referencing categories. Start with an explicit category request rather than claiming an existing playlist table. Use `validateWeeklyProgramme(draft, scope)` from `apps/shared/weekly-programme.js`.

Example draft (synthetic identifiers):

```json
{
  "companyId": "company-a",
  "stationId": "station-a",
  "revision": 4,
  "timeZone": "Asia/Dushanbe",
  "rules": [
    {"id":"morning","weekday":1,"startMinute":540,"durationMinutes":120,"categoryId":"jazz","enabled":true}
  ]
}
```

- ISO weekdays 1–7 (Monday–Sunday), minutes since local midnight (0–1439).
- Duration 1–1440 local wall-clock minutes, half-open start inclusive and end exclusive. Whole day and overnight windows are explicit; Sunday wraps into Monday.
- Valid IANA time zone, normalized by the runtime. Unknown/fixed numeric time zones fail validation.
- At most 256 rules; unique bounded identifiers, no overlapping enabled windows. Disabled rules are validated but never selected.
- `scope` contains the already-authorized company ID, station row, category rows from that company and expected persisted revision. The draft cannot choose another company/station/category or a stale revision. This module cannot authenticate a caller: the eventual admin API must still enforce role, company access and a transactional revision check. Read-only viewers may preview an authorized plan; mutation/publish must be denied by the API, not by trusting the UI.

Validation returns an immutable snapshot. `programmeAt(plan, instantMs)` only accepts that validated snapshot and an explicit UTC epoch millisecond instant. It returns either `scheduled` (rule ID, requested category ID, station/company, revision and local time) or `unscheduled`. It never selects a track or authorizes playback.

### Daylight saving time

Evaluate each actual instant in the plan's time zone. A spring-forward gap contains no actual instants, so a rule wholly within it is not selected. A longer local rule that spans the gap selects actual instants on either side. A repeated fall-back hour is evaluated at both real instants, returning their distinct UTC instants; it is not evidence of a second playback event or permission to enqueue twice.

## Planned integration gates

1. R2: authenticated, versioned draft storage and translated calendar preview, overlap/error guidance, view/edit role checks, category deletion and stale revision handling. No writes on rejection.
2. R3: deterministic queue simulation consumes the requested category, checks every track's company/rights/availability at its intended playout time, enforces repeat/rotation policy when feasible, and exposes an honest unscheduled/no-eligible-media reason. Do not silently pick a foreign/ineligible track.
3. An actual playout event is distinct from a planned selection. Handle repeated DST hour, ordered plan signatures and restart without duplicate publication. Require full real integration tests before enabling any broadcaster behavior.

Run the pure schedule tests:

```bash
node --test tests/weekly-programme.test.mjs
```

Tests cover local and UTC boundaries, overnight/weekly wrap, spring/fall DST, empty/disabled windows, invalid/duplicate/overlapping rules, company/category scope, stale revision and immutable previews. No database, admin API, actual user controls or broadcast service are invoked.
