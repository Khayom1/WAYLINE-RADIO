# Rights-aware queue preview

This is a **planning-only** engine, not a new broadcast runtime. It is designed
to consume the programming calendar's requested category at an actual UTC
instant and return an explainable, deterministic planned track or standby.

## Contract

Call `previewPlayout({scope, demands, tracks, verifiedUploads, history, seed,
repeatWindow})` in `apps/worker/src/queue-preview.js`.

- Scope must be an already-authorized, active company and its active station,
  current schedule revision and that company's category rows. This function
  validates identity consistency; it does not authenticate any caller.
- The draft calendar's `programmeAt` contract supplies the company ID, station
  ID, revision, UTC start instant, category ID and rule ID. An independent,
  validated calendar adapter is required; this module does not accept a
  category suggestion as permission. Instants must be strictly increasing,
  including both distinct UTC instants during a repeated DST hour.
- Inventory is a current track snapshot, with a trusted file-check snapshot
  mapping track ID to its normalized managed upload path in `verifiedUploads`.
  A caller must obtain this evidence from the managed-file resolver, not
  from an unverified URL or filename. Duplicate track IDs are not eligible.
- For each intended start, the existing rights policy checks active status,
  verified commercial and streaming rights, complete rights metadata,
  managed upload syntax and inclusive UTC date expiry. Track company and
  category must match the authorized station and scheduled category.
- Confirmed prior playout entries may be passed as `history` with
  `kind: "played"`, company/station ID, track ID, title, artist and actual UTC
  start. Foreign, future and non-played records do not influence the preview.
  Previously planned choices affect repeat avoidance only inside this preview.
- An unscheduled slot or a category with no eligible track yields standby.
  The selection first avoids recently played track IDs, artist names and
  titles. If impossible, it relaxes artist/title separation, then track
  repetition, with an explicit reason; it **never relaxes rights or tenant/
  category scope**. Selection is stable across inventory order for the same
  seed, revision, UTC instant and inputs.
- Output includes immutable ordered entries and a SHA-256 identity over the
  ordered decisions, repeat-window setting and planner version. It includes
  track IDs, not paths, rights proof URLs, or private metadata. Entries are
  `planned_track` or `standby`, never playback events.

The preview is bounded to 256 start instants, 10,000 tracks/file checks,
1,000 history records and a repeat window of 1–20 entries (default 3).
Unvalidated scope/demand/input fails without partial output.

## Before actual playout

The current broadcaster still uses its existing rights-cleared shuffled
playlist. This preview deliberately does not replace it. The planner does not
know actual media duration, cannot guarantee a slot boundary or predict
when a track will finish, and does not prove human review of license claims.
Actual integration requires an authenticated revisioned schedule, trustworthy
file and duration checks, rights reassessment before each entry and through
the intended duration, ordered execution plus confirmed playout events,
restart/lease/recovery checks and native/isolated integration acceptance.
A rights-cleared planned ID is not permission to play music.

## Verification

```sh
node --test tests/queue-preview.test.mjs
```

Synthetic tests cover scope, category, duplicate ID, file-evidence and rights
rejection, UTC expiry, explicit fallback and 1,000 seeded planned selections.
No media is generated, loaded, played or broadcast by these tests.
