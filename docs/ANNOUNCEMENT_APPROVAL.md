# Announcement review and approval (development candidate)

The operator reviews all three complete language versions, priority, scheduled time and expiry before approval. The first approval click opens the disclosure and focuses its summary; the operator must then deliberately approve. Each title and message is identified and retains its own language, and line breaks remain visible. The client verifies the same current rendered row, exact version, company, role and confirmation scope before sending the existing versioned PATCH. In local demo mode, approval remains local and does not request audio generation.

A connected announcement list is eligible for review only after a current, successful nonredirected HTTP 200 scoped GET and successful render. The bounded list must contain unique rows for the selected company with exact positive string row versions and known statuses. A pending, failed or superseded fetch invalidates the prior review even if its rows remain visible. A stale or unknown write triggers refresh-only admission; a second deliberate review is required after a later successful authoritative render. No request is automatically replayed. When a matching HTTP 200 receipt confirms approval, both its submitted and confirmed row versions remain fenced against later contradictory draft snapshots in that connection, including a receipt arriving after the old UI scope is revoked; it does not publish a stale success notice. A different valid fresh revision still requires new review.

Approval is considered confirmed only for an exact same-company HTTP 200 receipt matching the submitted six text fields, priority, schedule and expiry, with approved status and a different valid row version. A mismatched, redirected, unavailable or otherwise ambiguous response is not described as saved. A confirmed row does not prove that audio was generated, delivered, or broadcast. Existing server authorization and version checks remain authoritative; these are same-tab connection and presentation fences, not cross-tab, reconnect or server idempotency guarantees. No actual operator account, broadcast, generated media or external service is used in the synthetic tests.

The focused Node tests cover exact rendered language/text, confirmation, scope changes, duplicate actions, fresh snapshot admission, unknown and confirmed stale versions, and maliciously malformed or foreign response data. Native Chromium, real API/PostgreSQL, physical device and actual broadcast validation remain separate; no integration or production readiness is claimed for this draft.

The extended native Chromium acceptance fixture prepares two synthetic
companies, retains the existing schedule and chooser regressions, and
uses actual DOM review controls with only intercepted transport. It checks
the three interface translations, all complete language fields and metadata,
cancel/HTTP 202 refresh-only handling, an exact HTTP 200 arrival after a
company A–B–A transition, both contradictory stale-version fences, and a
subsequent distinct revision's saved-only receipt. The new native run is
pending; syntax and Node source evidence are not browser execution.

### Editing an expiry

The expiry editor accepts an explicit ISO date, time and zone with up to
three fractional-second digits. Impossible Gregorian dates, 24:00, offsets
beyond ±14:00, and values at or before the current time or scheduled
publication are rejected before sending. Blank input clears expiry. An
invalid existing publication date prevents setting a new expiry. The
editor captures the selected company, exact current row and version, status,
publication, expiry, connection and role before prompting; stale proposals
are discarded. UTC must serialize to a canonical four-digit-year timestamp.
The server remains authoritative. The PATCH uses no-store and refuses
redirects; only HTTP 200 with exact tenant, row, status, expiry, and a
new distinct valid row version is a confirmed save. A failed refresh after
that receipt gets a separate saved-but-unavailable notice; malformed,
partial, redirected or unconfirmed responses do not claim success. The
next expiry action on an unresolved row reloads a fresh witnessed list
without submitting or prompting; a confirmed receipt also blocks a
contradictory old revision. A late response cannot refresh or display a
result for another company/session. This fence is in memory for the original
connection and expiry action, not a durable or global mutation lock. Local
storage failure keeps its warning. This is browser-source and synthetic
evidence, not live scheduling or playout verification.
