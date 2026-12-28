# Control-center evidence and multilingual rights reasons

Development follow-on to the merged administrative startup repair. The control center reports server reachability, recent worker heartbeats, and public playback as separate observations. A reachable HTTP endpoint or recent heartbeat does not establish actual public stream playback. Unavailable and unconfirmed reports are distinct; account/company changes invalidate older health results.

The rights list explains the first failed metadata condition in English, Russian or Tajik, including the existing date-only expiry rules. The same ordered eligibility predicates and company filters remain unchanged. An audio path recorded in metadata is not proof that a file exists, that music is legally licensed, or that playback occurred. The server remains authoritative for authorization and broadcast eligibility.

Local synthetic tests cover scope, timing, all nine eligibility verdicts and localized reason labels. The native browser test uses a disposable synthetic catalog and intercepted transport; it performs no actual API, media, upload or broadcast operation. Native acceptance on this follow-on is pending. No production or physical-device validation is claimed.

### Responsive navigation and keyboard access (next candidate)

The narrow control-center sidebar is now a non-modal disclosure: collapsed
navigation is visually hidden and inert, with aria-hidden and accurate
localized toggle labels. Opening moves focus to the current available
navigation item; a visible localized close button, Escape, and navigation
restore focus rather than leaving it hidden. Focus or clicks leaving the
non-modal drawer close it without stealing valid external focus. Desktop resize restores the ordinary visible navigation. The menu
and navigation actions reserve 44 CSS-pixel minimum targets. No new
permission, company access, request, data write or broadcasting behavior
is introduced.

The native fixture prepares actual local-demo Chromium checks in EN/RU/TG
at 320/360 CSS pixels for toggle geometry, inert, ARIA, focus, Escape,
Tab, page selection, desktop restoration and no API requests. Native
browser and physical screen-reader/device execution remain pending; the
source and fake controller tests are not conformance evidence.

### Analytics observation (prospective)
The selected company, account/role scope and range epoch must match the
accepted analytics response before its metrics or CSV may be used. Both read paths require exact HTTP 200, no redirects and no-store. The current API response has no company echo; company isolation relies on the scoped server request and exact local session/company ticket, not a payload proof. An
A–B–A company or 7–30–7 period change discards old responses. A current
empty response displays actual zero; unavailable or mismatched data displays
an em dash and a localized status with export disabled. The file name uses
the current admitted period, not an earlier result. Daily rows must reference
a returned station with unique station/day keys and valid nonnegative integer
metrics. This does not change the server's rolling versus UTC calendar
definitions, verify deployed aggregate correctness, or prove tenant data from
a live server. The native synthetic fixture holds a 30-day response and
checks all three languages, direct stale export denial, and later acceptance.
No real API, credentials, downloads, media or actual browser run in this slot.

## Audience analytics windows and grid

The existing analytics endpoint returns separate summary and daily-query
observations. Summary counts completed sessions started in the requested
rolling server period; the `sessions_24h` count is for completed sessions
started in the last 24 hours. The daily query cross joins each company
station with exactly N consecutive UTC calendar dates including the
server's current date, returning zero buckets too. The windows can differ
and their totals need not match. Reported active sessions are not verified
unique people. The endpoint has no shared as-of timestamp, and no client
clock is used to infer one.

The dashboard treats partial, invalid, duplicate, nonconsecutive or
misaligned date/station grids as unavailable for display and export, rather
than filling absent cells with zero. The station names must match the
summary observation; concurrently changing station sets or names may
therefore require a fresh response. Empty stations plus empty daily is a
valid empty observation. Exact integer totals are required. A read witness
remains scope/range fenced. Existing CSV tables and columns remain, with
an interpretation section appended. EN/RU/TG labels explain the windows.
No server, database, production or native browser execution is claimed.

## Collected information review

Information review is based on a current immutable company/role/session
read witness: HTTP 200, nonredirecting and no-store, with scoped unique
items, exact valid database row versions, status and original/translation
fields. An unavailable review list is not presented as genuinely empty.
The operator's attached current row and navigation epoch are captured;
navigation, identity, revision or scope changes revoke an unfinished
proposal.

Approve stages all three language versions without changing either the
local demo or shared data. A cancelled prompt ends the proposal immediately.
Text must be nonempty after trim and within the existing API limits
(500 title/5,000 body). The original-language text is preserved in the
proposed translation; no silent truncation. Both approval and rejection
require explicit final confirmation; rejection prompts no translations.
Demo changes remain in browser-local state; if local storage is denied, the existing warning is retained and changes may be tab-only. No actual publication.

Shared review uses the existing scoped PATCH and requires an exact
nonredirected HTTP 200 item receipt with unchanged original fields, expected
status/translations and a distinct valid row version. A successful receipt
does not prove listener publication, TTS generation or delivery. Ambiguous
response never claims success; the next unresolved row action loads a fresh
list without replay. One review lease covers the complete proposal and
receipt/refresh settlement. A confirmed save whose list refresh fails is
separately labeled. These are same-tab connection/action fences, not
durable or cross-tab idempotency. Native browser and deployed API/PG
verification remain held; no real material was approved or rejected.

### Feed source creation (prospective)

The Add source action stages the name, HTTPS feed URL and language as a
proposal. Cancel at any field or at confirmation sends nothing. The
original account connection, company, role and attached Information-page
control remain current throughout the proposal, including observed
navigation or account/company changes. Credential-bearing URLs and basic
local hostnames are refused before submission; the server and collector
remain authoritative for network/DNS/redirect restrictions.

A successful configuration requires the API's exact nonredirected HTTP
201 source receipt with its UUID, original company, normalized name,
canonical URL, original language, RSS default source type and enabled
flag. A failed list refresh is distinct from an unconfirmed creation.
Neither establishes collection, publication, or broadcast. A canonical
company/feed URL that has already been submitted cannot be submitted
again in the same API connection: another explicit action checks the
list by read-only refresh, without automatic retry or invented server
idempotency. A different explicit connection can inspect the actual list
and the server retains its unique company/feed constraint. Demo changes
only affect the current browser; storage denial reports tab-only state.

Synthetic Node checks exercise Cancel, prompt/view scope changes, exact
and ambiguous receipts, retry fencing, stale denial, and storage failure.
The disposable native fixture intercepts all transport. It prepares
actual Add-button clicks for cancellation, an ambiguous HTTP 202,
read-only repeated URL check, and an exact HTTP 201 receipt. No real API,
feed address, collector, account, publication or broadcast is contacted.
Native Chromium and deployed behavior remain unverified.

### Audit pagination integrity (prospective)

The activity log accepts an actual HTTP 200, nonredirected, no-store page
with the requested limit 50 and exact offset, a boolean continuation flag
and unique canonical positive BIGSERIAL IDs represented as decimal strings.
The server does not echo the tenant in this response: isolation depends on
the captured admin connection, role, company header and current scope.
Each new full refresh invalidates pagination authority; earlier same-scope
rows remain explicitly previous observations if the first page is
unavailable. Rows from other scopes are never projected. An exact empty
first page is distinct from an unavailable page.

An overlapping, internally duplicate, empty-after-more or malformed next
page cannot append or advance the offset. Previously received rows remain
visible with a localized recovery notice and no further paging until the
operator explicitly refreshes recent activity. A stale request cannot
append or apply a denial to a replacement connection. The available API
offset ceiling is 5,000, and the UI does not request a larger offset.
Offset pages are separate reads: insertions/deletions can shift records
without an observable overlap. Even an accepted final page does not prove
complete history. No new audit export, server cursor or retention policy
is added.

Node fixtures cover exact receipt metadata, overlap, duplicate IDs,
malformed continuation, offset/generation/scope replacement, previous
observations and unavailable versus empty results. The disposable native
fixture prepares intercepted first/overlap/explicit-refresh/final page
interactions and localized notices. No actual API, operator account,
audit records, media or deployment is used; native execution is pending.

### Team access-list and row-action scope (prospective)

Member and pending invitation lists now require exact nonredirected HTTP
200 with no-store, the captured account/role/company and current refresh
generation, unique actual UUID rows and the server's role and date shape.
No tenant echo or row version exists in these endpoints. The two reads
are separate, not a joint transaction or proof of current server roles.
An old-generation denial cannot disconnect a newer view through these
Team reads. An incomplete or unavailable list does not show stale private
rows or claim an empty roster. A localized status and explicit read-only
refresh are available.

Existing remove-member, change-role and revoke-invitation actions require
the exact current attached Team row, list, original actor/tenant/role and
observed page epoch before and after the modal. The actor cannot remove
or change their own membership, and a company administrator cannot assign
platform or company administrator roles beyond the existing server policy.
A role change has an explicit target/role confirmation. Cancel makes no
request. The existing server-scoped HTTP 200 acknowledgement requires
exact ok=true (and the submitted role echo for PATCH); this is not a
target-row or tenant echo, and no server CAS is invented. Read-only
refresh after a confirmed receipt is distinct from an unconfirmed change
or failed refreshed lists. No automatic mutation replay is allowed; an
uncertain outcome retires a same-connection/company observation acquired
before settlement, including an observed scope ABA, without invalidating
other companies or connections. An explicit fresh read is required.
Invitation creation and the server's own authorization, last-admin rules
and concurrency policy are unchanged.

Synthetic Node tests and a disposable native fixture use intercepted
lists and a synthetic member role acknowledgement, not real access
changes. Native/source-only preparation covers stale Team navigation,
malformed list recovery, self controls and exact fresh receipt. No real
account, invitation token, permission change, API or deployment was used.
Native browser execution remains pending.

### Login dialog feedback and focus (prospective)

The native modal now contains a persistent, polite, atomic status region
for the latest sign-in attempt, instead of depending on a toast below the
modal backdrop. The title, description, field labels, placeholders,
actions and safe pending/failure messages follow English, Russian or
Tajik. Server error text and exception text are never copied into this
sign-in status; credentials are not included. During a modal sign-in,
background toasts are suppressed, and the exact current attempt owns
the final sign-in or tentative company-refresh feedback. The existing
authentication, validated session storage, company access and
supersession logic remain authoritative and are not broadened.

Opening focuses the email field synchronously after the dialog opens:
no delayed callback can steal later password focus. Cancel, native close
and fresh reopen retire the earlier attempt and clear status; an old
queued close event cannot cancel a reopened dialog. An attempt originating
in the native modal must still have its original dialog open at every
auth/initial refresh boundary, even before a queued close event; closing
cannot persist a held result. Success closes and clears status/password
as before. No new credential storage, retries or real sign-in is introduced.

The Node fixtures exercise latest/superseded/canceled attempts, failed
initial refresh, native-close-only/reopen, focus and localized markup.
A disposable native fixture prepares three-language modal checks and
intercepted synthetic auth failures, including a late synthetic response
after close/reopen and close-only; no actual network auth, credentials,
account or session is used. Native browser and assistive technology
execution remain pending.


### Library category identity and language

The category selector uses separate identities for all categories, tracks
without an assigned category, and exact named categories. Named choices are
grouped under a localized heading; the literal name `all` does not mean all
tracks, and a category actually named `Uncategorized` is distinct from an
unassigned track. The remote list keeps category absence instead of inventing
a category name. Search and category predicates apply equally to the library
and its blocked-rights table. A same-company/same-connection rerender or
language change retains a still-available category; switching company or
connection or removing a custom choice returns to all categories without
changing the search. The actual names are not translated or modified. Search
and filter labels and the two non-name choices are available in EN/RU/TG.
These are read-only browser controls, not API requests or changes to rights,
catalogue data, or storage. The synthetic Node regression covers exact
category identity, locale and tenant scope; the prepared Chromium fixture is
syntax-checked only, not native execution.


### Track-intake cancellation and catalogue confirmation

The existing Add Track prompt chain is staged; Cancel on any of its fourteen
questions aborts before any browser storage or API action. The attached
library control, current view, connection, company and editor role must still
match on every question and before submission. Deliberately blank optional
fields and literal YES/VERIFY requirements remain distinct from Cancel. New
blank or reserved Uncategorized category input is unassigned, matching the
server convention, while existing named catalogue categories remain unchanged; no
new confirmation dialog or upload action is introduced. The labels and
result notices are EN/RU/TG. Shared metadata is bounded by the actual API
field lengths and URL/date requirements rather than silently clipped.
A shared submission accepts a nonredirected HTTP 201 with exact returned
normalized metadata, company, active track ID/version, expected assigned or
unassigned category ID shape and no managed audio, plus the server's false
broadcast-eligibility flag. The INSERT response does not echo the category
name; no claim is made that the name or playback was independently verified.
An uncertain response does not claim success or automatically retry. A
confirmed metadata receipt and a failed library refresh have distinct
notices. Local demo storage failure is explicitly tab-only. A synthetic
native fixture checks Cancel at every step and observed library-view ABA,
without a real upload, account, API, media or broadcast. The native fixture
is syntax-checked only.


### Track metadata editor admission and receipt (prospective)

The existing fourteen Edit Track prompts keep the original attached library
row, exact track identity and reviewed fields, selected company, account,
role, connection and view. Cancel or any scope change abandons the staged
proposal, including a library/company round trip during final VERIFY.
Optional blanks, existing literal category names in the demo, and exact
YES/VERIFY assertions retain their distinct meanings. Shared metadata follows
the API normalization/length/date/URL contract; the client does not silently
clip overlong proposals. The PATCH uses the captured scoped credentials and
row version, with no redirect or automatic retry. This is UI admission, not
a replacement for the server's company/ID/version and rights controls.
The nonredirected HTTP 200 row receipt must contain the exact normalized fields,
company, ID, changed canonical row version, unchanged managed audio path,
active flag and expected category ID shape. Because the PATCH response does
not echo the category name, only the existing authorized library refresh with
the same exact receipt version, fields, category ID and category name can
confirm the catalogue update. An ambiguous result, conflict, failed or
contradictory refresh, or retired view cannot claim confirmation or playback.
Local storage failure is explicitly tab-only. Synthetic Node and prepared
native fixtures test cancellation, retirement at VERIFY, HTTP 202 uncertainty,
and exact scoped receipt plus refreshed category. No real API, database,
account, audio, broadcast, or native browser execution is claimed.


### Library metadata evidence and programme prerequisite (prospective)

The shared catalogue no longer derives a positive badge from local alias
truthiness or browser time alone. It requires exact selected-company raw
ownership, the active flag, canonical rights fields and the server's own
explicit boolean `broadcast_eligible: true` from the last loaded catalogue.
Absent, malformed, false or contradictory evidence remains unconfirmed;
raw missing rights and invalid expiry/path retain specific reasons.
A different raw company is not shown as part of the selected library or
its custom category list. The localized positive label is a last-report
metadata check, not permission to broadcast, future clearance, human
verification or proof of playback. The local browser demo retains its
existing checks, distinct from server evidence. No new request, storage
operation, mutation or server policy is introduced.

Programming readiness is a separate prerequisite. The existing upload
path measures source duration only for its 60-minute admission cap, then
normalizes media and records path/type/size; neither the database nor
track-list response records the measured normalized output duration.
Never infer duration from bytes, fixed bitrate or metadata defaults.
The separate offline planner draft #18 requires explicit scoped inventory,
measured duration_ms, schedule and inventory revisions, as-of UTC and
bounded UTC window with rights checks at start and end-minus-one. The
historical #11 weekly validator/held adapter requires exact station and
category identity, revision, explicit IANA zone and fold-offset selection;
gap/ambiguous/duration failures remain explicit. Current admin UI cannot
assemble that authoritative input. A later integration must obtain
normalized-output duration bound to immutable media identity/version,
snapshot the current authorized company/station/category rows and
revisions, resolve local dates with an explicit timezone/DST policy, and
validate rights at each planned interval as well as actual dispatch.
Any permitted preview must be clearly marked simulation, show missing or
excluded candidates and standby, and never publish or start playback.
This change does not add a schedule, media probe, database field, planner
entry point, live playback, rights grant or new API authority.
