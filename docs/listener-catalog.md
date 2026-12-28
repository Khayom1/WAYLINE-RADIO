# Station discovery and local favorites

The listener can search the currently available station catalog by station name,
company, description or slug. The search is case-insensitive, preserves distinct
letters in Tajik and Russian, and matches all entered words. It filters the
catalog only: it never switches the active station or starts playback.

The independent star button marks a public company/station identity as a favorite.
Choose **Favorites only** to filter the visible catalog. Favorites are stored
locally in the current browser (up to 100); no account or server-side tracking
is added. A favorite for an unavailable station does not create a station or
start a stream; it can reappear when the same identity returns to the catalog.
Search text and filter selection are not saved.

### Cross-tab favorites (next candidate)

A clean tab re-reads the current, bounded saved favorites on same-origin
storage events and on visible/page restoration. It never writes or starts
playback just to synchronize. A malformed or unreadable snapshot retains
the last known displayed list and shows a warning. A tab with unsaved
local changes does not silently overwrite them with another tab's list.

Open **Manage favorites** to remove a saved identity, including one that is
no longer listed, without switching playback. **Clear all favorites**
requires confirmation of the exact reviewed local revision and storage
snapshot. Observed changes while the confirmation is open require reviewing
again; when saved storage cannot be safely changed, the prompt explicitly
describes a tab-only clear. An explicitly confirmed clear can reset a known,
unchanged malformed saved snapshot. This is not an atomic cross-tab merge:
storage can change between a final read and write, and unobserved ABA is not
detectable. Clearing browser site data also removes saved favorites.

Synthetic Node tests cover owned events, missed events, dirty state,
read denial, malformed data, and reentrant/observed ABA confirmation
changes. The added two-tab Chromium fixture uses genuine same-origin
trusted storage events and real favorite clicks without media; native
execution is still required for this candidate.

The existing catalog status continues to distinguish demo, stale, loading and
unavailable catalogs from an empty search result. Unchanged catalog polls avoid
rebuilding the card list. A changed list attempts to retain focus on the same
control if it is still visible. Real-browser keyboard, mobile viewport and
PWA update acceptance remain required; Node fixtures do not establish those
native behaviors or real stream performance.

## Browser acceptance

The read-only public CI job uses the installed Chromium/ChromeDriver and a
disposable local HTTP catalog with synthetic station records, blank stream URLs
and empty announcements. It checks native DOM selection, multilingual search,
saved favorites, focus across catalog refresh, removing an unavailable favorite,
and narrow 320/360px desktop-emulated viewports. It blocks remote font requests,
does not play or download audio, and asserts zero loopback media requests.
The job does not establish physical mobile, lock-screen, PWA offline update,
actual broadcast or external-font layout performance. The regular Node and
Docker CI gates remain separate.

## Playback and shell safety (development candidate)

The proposed listener no longer attaches a configured media source until an explicit Play action. Preparing, buffering and reconnecting are distinct from confirmed playback; a Pause or station switch resets pending transport. Automatic company announcements require confirmed radio playback. Their end/error callbacks now require a matching current bound source and actual current media evidence; this mitigates stale events but is not proof of the originating event identity. The selected announcement language is preserved explicitly in title and body markup. A mismatched old listener HTML and new JavaScript fails closed with a localized reload message rather than fetching API data or attempting playback.

These behaviors have passed local synthetic DOM/media/timer fixtures. Hosted Chromium acceptance covers the normal catalog, controlled no-body stream cancellation, synthetic multilingual announcement DOM and mismatched shell. The new native checks are pending, not evidence of real speaker audio, a physical Android device, or live broadcast. The matching versioned full app shell, including the independently reviewed administration interface, remains a separate integration gate.


## Selection-only station links and reverse-pair defense (development candidate)

A fragment such as `#station=example-company/example-station` is resolved only against a fresh verified public catalog. Both parts are public slugs, not private IDs, credentials or stream URLs. The exact unique station is selected without starting audio. Invalid, unavailable, duplicate or unverified links do not substitute another station or a saved demo; a catalog outage clears linked selection and requires fresh verification and a new Play action.

The listener HTML pins the current entry module with Subresource Integrity. If an older network-first service worker returns the former player bytes for the new page, a supporting browser must reject those bytes before the old player can ignore the station fragment or start catalog selection. The initial Play control is disabled and the visible loading/reload instruction remains. The existing new-player/old-HTML mismatch guard remains. The exact entry hash is not a complete production shell graph, does not independently verify transitive modules, and does not establish offline rollout safety. The historical player blob d4be20ec99b4c9e46df1efa417b5e1a8b72a43cb remains in Git history; its recorded SHA-256 differs from the current entry integrity value. The previously copied executable historical renderer was removed from the browser fixture after a CodeQL DOM-to-HTML alert. The replacement is an inert synthetic marker with a positive execution control using its matching digest, and a reverse-mismatch check requiring that the same marker never executes under the new page’s integrity value. It does not claim to re-execute exact historic player bytes. Fresh native synthetic reverse-pair checks are required; actual versioned production routing/staging remains a separate gate. No public link distribution or real playback is implied.

## Automatic announcement mixing (proposed compatibility guard)

Some media implementations ignore or reject a programmatic audio-volume change.
Before attaching an automatic announcement, the listener requires exact
readback of the reduced radio volume (never more than 0.22). Already-low
volume is accepted without raising it. If the required write throws, is ignored,
or reads back another value, the automatic overlay is blocked for the selected
station session. The listener attempts to restore its original radio volume,
does not pause or mute the radio as a fallback, does not consume the queued
announcement as played, and does not keep retrying this unsupported mix. The
saved auto-announcement preference is unchanged. Company Updates still display
manual text and the selected-language audio control when available. The
readback is a capability signal, not evidence of audible mixing.

The proposed native acceptance replaces media element transport and volume
properties with deterministic synthetic adapters inside a disposable local
Chromium origin; media URLs are blocked and no native audio is played. This is
not physical Safari, Android, audio-ducking or real-stream proof. The preceding
immutable shell, production routing and receiver gates remain independent.

## Verified public link display (next local candidate)

The explicit **Show station link** control appears in the listener with
English, Russian and Tajik labels. It reveals a read-only, selected field for
manual copying only when the chosen station has a unique exact public
company/slug identity in a verified online catalog. The generated link uses
a same-origin immutable listener entry and the selection fragment; it never embeds
the stream address, page query, credentials or a private identifier. It does
not invoke clipboard, system share, media playback, or automatic navigation.
Selection, observed outage, failed or ambiguous catalog evidence clears the
display. A response started before an observed offline/online transition
cannot grant link verification, even if the browser is online when it
completes; a new current catalog response is required, and the user must
explicitly reveal the link again.

The proposed native synthetic fixture holds initial and refresh catalog
responses separately, checks the distinctly named old response is actually
processed while the new response remains withheld, and exercises manual
selection, localized 320/360px layout, catalog failure, duplicate slug and
no clipboard/share/play or media requests. The controlled connectivity events
are synthetic, not proof of actual network behavior on physical devices.
The current root alias is not a share target. The catalog must explicitly
advertise a compatible immutable entry; absence or an invalid value disables
link display without blocking ordinary station selection. The local Node suite and response-gating
transport passed; Chromium acceptance for this next candidate has not yet run.

### Foreground verification (next candidate)

A verified public selection-only link is valid for display only while this
listener document is active, visible and online. Hiding the document or
receiving pagehide revokes the link immediately, clears the previously shown
value and invalidates requests admitted before the transition. Responses
started while hidden cannot grant verification after return. A pageshow or
visible refresh must complete with a fresh valid public catalog before the
Show control is enabled again; the value is never revealed automatically.
This changes link-display authority, not the user's playback intent, and does
not introduce clipboard, share or media operations. The native fixture uses
synthetic visibility/page events and real delayed loopback HTTP responses;
no actual BFCache, device background behavior or physical phone is yet proven.
### Qualified link capability contract (next candidate)

A successful current same-origin public stations response must be status 200,
nonredirected, basic, network-only (Cache-Control: no-store), with exact
X-Wayline-Station-Link-Entry: /_wayline-shell/<64 lowercase hex>/index.html.
The entry is a public content-addressed listener route, not a private token.
A missing/malformed capability (including root aliases, external URLs,
queries, fragments or comma-joined values) does not grant link display.
A changed or withdrawn capability removes any previous shown value without
changing station selection or playback intent. Only an explicit Show click
can reveal the current eligible link.

Server-side advertising is a separate R3 prerequisite: exactly the active
verified package must contain a selection-only compatible listener and all
its pinned dependencies. Retained or missing qualified routes must resolve
only their original verified package or fail explicitly, never redirect to
an unqualified legacy root or a different revision. An old API must omit
the header. The immutable route avoids the legacy-root wrong-selection
hazard, but future retention and availability require actual deployment
validation; no permanent availability promise. Synthetic native fixture
directories are not descriptor-verified production routes. Actual mixed-fleet
routing and Chromium acceptance remain pending. No real broadcast or media
request is required or authorized by these checks.

### Listener typography and announcement preference (next candidate)

The listener stylesheet no longer imports remote fonts. It uses installed
font faces when present and a system sans-serif fallback otherwise. Fonts
and line breaks may differ by device; this is a reduction in the listener's
font-network dependency, not a claim that all site or stream requests are local.
The announcement preference keeps its existing checkbox semantics and gains
a full-width, wrapping label with a minimum 44 CSS-pixel height. No change
to opt-in, playback, station selection, or saved preference behavior is made.
The native fixture includes EN, RU and TG at 320/360 CSS pixels; this
candidate still needs a real Chromium run and physical-device acceptance.

### Discovery and selection-link controls (next candidate)

The listener header reflows its brand, language selector and control-center
link at narrow widths. Discovery search, favorites and station cards use
more visible interactive boundaries, minimum 44 CSS-pixel targets for
compact actions and a nonshrinking checkbox glyph. The existing read-only
selection-only link uses matching button/input boundaries and visible focus.
Hidden link controls remain hidden. No change to station selection, media,
sharing/clipboard, permission or storage behavior.
The native fixture covers seven discovery controls and two link controls
across EN/RU/TG at 320/360 CSS pixels with element hit tests and computed
boundaries. Native browser and physical-device tests remain pending; palette
math and source tests are not WCAG conformance or rendered proof.

### Dynamic listener status (prospective)
The existing polite, atomic player status owns its text rather than being
replaced by the generic static translation pass. Repeated identical states
leave the text node untouched; a real locale or state change publishes only
its final localized message. No selection reports the localized choice
prompt. The unchanged shell-mismatch loading/reload fallback remains
available before successful initialization. This changes generic feedback,
not stream binding, playback, reconnect timers or announcement consent.
A source regression observes exact writes with synthetic state; the native
fixture prepares actual DOM MutationObserver checks across English, Russian
and Tajik while audio remains detached. No new actual browser, media,
assistive-technology or device result is claimed.

### Exact selected-station continuity (prospective)

Periodic catalog updates preserve a selected station only when its public
company and globally unique station slug still match. A missing company,
replacement company or duplicate slug ends the previous selection, cancels
radio/announcement intent and requires deliberate selection again, even if
the stream address is unchanged. An ambiguous first slug is not implicitly
selected. Missing, invalid or conflicting company/slug identities are disabled
for explicit selection as well; a click must still match the exact rendered
public identity. A valid legacy demo company alias remains supported. Normal same-company catalog updates keep existing playback behavior;
a changed source still requires an explicit Play. Keyboard focus only returns
to the same public station identity, never a replacement with the same slug.
This is public identifier continuity, not proof of a database record identity
or a real receiver. The local tests use synthetic media state and prospective
native tests use a disposable catalog with no media requests; physical and
actual browser validation remain separate.

### Exact public announcement company evidence (prospective)

Both ordinary station selection and verified station links admit remote
announcement rows only when an explicit canonical server `company_slug`
matches the current selection and no conflicting camel-case alias is present.
Foreign, missing or contradictory rows are excluded before rendering and
automatic queue selection. A successful empty/foreign-only response never
falls back to local demo data; stale manual controls are detached normally.
Local demo fallback remains text-only, requires an exact unique local company
slug and ID with consistent row/selection aliases, and cannot construct remote
announcement audio URLs or auto-play. This is a defensive client scope check,
not independently verified receiver or storage authorization. The actual
remote endpoint remains unchanged. Synthetic tests do not make live media
requests, and the prepared native DOM fixture is not an actual browser result.

### Automatic announcement deadline at tentative playback (prospective)

The public feed's explicit UTC expiry is checked at enqueue and again before
each fresh automatic attachment, paused resume or retry. A declared malformed
expiry fails closed; missing/null remains no declared expiry. Equality with
the deadline is expired. The queued item retains its exact selection
(company slug, optional company ID, station slug and language) from the
accepted feed. Unknown or changed selection cannot authorize the old item.
No arbitrary missing/limited-feed response is interpreted as withdrawal.

An expired/retired queued item is removed without making it a played
announcement; an already-confirmed actively playing item is not stopped just
for crossing a clock boundary. Before a resumed/tentative attempt, or after
an unresolved play promise settles, the same binding and deadline are checked
again. Retirement revokes the exact active attempt before best-effort media
cleanup and restores the previous radio volume; uncertain cleanup blocks
further automatic mixing for that station session. These checks do not prove
that a previously requested native play ceased audibly. Explicit opt-out,
manual announcement controls and radio playback remain separate. No API,
worker, permission or playback authorization change.

The synthetic Node cases use an explicit clock and fake media state; the
prepared native DOM fixture advances its synthetic clock to the declared
deadline without making any actual media request. Native browser, physical
device and live receiver behavior remain unverified.

## Current listener control admission

A station card, favorite star or saved-favorite removal is actionable only
while the originating button is connected, enabled and contained in its
current control list. If a capture-phase catalog/UI change replaces the
button during event propagation, the old bubbling click is ignored even
when the newer row has the same canonical identity. The next deliberate
click on the attached current control works normally. Station/company
matching, favorite storage format, search/filter behavior and media
admission remain unchanged; no new permission, stream or automatic action.
The native source fixture prepares capture-phase replacement with real DOM
nodes and verifies unchanged selection/storage and no audio source before
normal current-button actions. Native browser execution is a separate gate.

### Manual announcement card continuity (prospective)

A refresh now preserves a manual control and its card only when the same
position still has the same exact unique announcement ID, selection/company/
language scope, API/demo origin, declared deadline/publication evidence,
rendered text and selected-language audio markup, coherent declared remote
company-ID evidence (when supplied), and the original DOM node. This is exact
source/render continuity, not proof of the audio bytes: the public feed does
not expose an audio content revision. Missing database ID remains compatible
with the slug-only API and is not proof of database identity. Explicit
contradictory aliases or disagreement with a known selected ID are rejected.
An update to another card or an unrelated tail append/removal no longer
replaces that unchanged node or interrupts its keyboard focus. A changed,
ambiguous, reordered or removed card is explicitly paused, cleared and loaded
before replacement; duplicates do not expose ambiguous manual audio. A new
station/company/language scope revokes old controls synchronously before a
new feed, and delayed responses may not repaint a newer scope. Observed
pagehide retires controls and pending feed authority; pageshow requests a new
idle manual list only, without queueing automatic announcements. Ordinary
background visibility is not prohibited. This does
not claim that moving media nodes preserves native playback; reorder
continuity is deliberately not attempted. Manual refresh filtering rejects
expired or invalid declared UTC deadlines and not-yet-scheduled API rows.
Expiry is evaluated on refresh, not a guarantee of immediate audio
cessation between polls. A catalog refresh that changes the optional company-ID witness immediately
refreshes the company feed. No new media requests, play attempts, audio policy,
server/graph import allowlist or remote permission changes are introduced.
Synthetic Node coverage models audio state and focus; the native DOM fixture
is prepared without playing or requesting media. Actual browser testing,
audio playback and physical device validation remain separate gates.

### Managed stream availability while Play is requested (prospective)

A live managed station that reports no live stream can retain the user's
existing Play request while its transport is detached. In that state the
player and chip no longer claim buffering. The localized status identifies
the latest successful explicit false report and explains that an existing
request may be retried when a live report returns; Pause remains enabled
to cancel. A failed/stale/demo catalog or missing/unknown Boolean is
displayed as unverified availability, not a new offline report. Device
offline and terminal playback policy/format messages remain distinct;
an actually confirmed media attempt still reports playing despite stale
catalog status. Online restoration immediately reprojects the latest
station knowledge even if no retry can currently be scheduled.

This is an availability/status projection, not a new transport admission
rule: existing source attachment, retry timers, explicit intent, autoplay,
announcement queue/mix and station-selection behavior stay unchanged.
Last known stream configuration may still be used by existing transport
logic, but its stale status is not advertised as fresh live evidence.
A reported no-live status is not proof of a remote receiver or broadcast.
Node tests exercise synthetic status transitions and no new media attempts;
the native DOM fixture uses the existing synthetic media adapter with all
media URLs blocked. Actual browser execution, media transport and physical
device verification remain separate gates.

### Idempotent already-selected ordinary station action (prospective)

A connected, enabled station button must still match the unique current
catalog row and its exact company/station selection witness. Deliberately
pressing the already-selected ordinary station now leaves that exact
current row unchanged. It is not a station switch: the selected card and
keyboard focus, pending Play or reconnect timer, confirmed radio state,
manual announcement controls and active announcement queue/mix are not
reset. The Play/Pause control remains the explicit way to interrupt
playback. No new automatic playback, network request, favorite mutation,
station link or permission action is introduced. A different station still
follows the existing deliberate selection reset, and selecting a linked
station explicitly still exits link authority as before. Matching only
a slug/company is not sufficient to establish current row identity.

The Node regression runs the actual attached-card click handler with a
pending synthetic Play promise, confirmed simulated radio/announcement,
and the exact reconnect timer. A different station still resets, and the
existing detached-card/linked scope/focus behavior remains covered.
The prepared native DOM fixture reuses synthetic media adapters and
blocked media URLs to exercise actual card focus and the pending promise;
no native browser, audio, operating-system controls, physical device or
real broadcast result is asserted.

### Retry backoff after confirmed recovery (prospective)

A recovered radio attempt resets the retry counter only when the same current
Play intent has both fulfilled play and sufficient observed media readiness.
Either the playing event or promise fulfilment may arrive first. Failed,
superseded or still-unconfirmed attempts retain the existing exponential
retry progression. A later interruption after confirmed recovery uses the
initial jittered window; no additional play or retry is initiated by
confirmation. The source regression uses fake media events and promises;
the prepared disposable DOM fixture also intercepts retry timers and blocks
media URLs. Neither establishes native playback, receiver or network timing.

### Repeated online observation during ordinary playback (prospective)

An online event still refreshes the catalog and announcements and restores
the existing offline-detached explicit Play intent. It does not schedule a
new reconnect when the exact current radio attempt is already confirmed,
and it does not reset the backoff counter of an already scheduled retry.
The current attempt/intent/readiness evidence is required, not an isolated
playing flag. Explicit Pause still cancels the pending retry. Linked
selection re-verification and its existing behavior remain unchanged.
Synthetic media/timer tests cover healthy playback, scheduled retry,
observed offline-to-online resume and cancellation. The prepared disposable
DOM fixture uses synthetic online events and blocks media URLs; no real
browser/media/network timing was measured.

### Online observation during an unresolved exact Play (prospective)

The ordinary online handler also avoids scheduling a replacement reconnect
while the exact current initial or retry Play attempt is unresolved. An
attempt-local pending identity is set before the existing setup/play effects,
and retired only by that attempt's own finally. The established explicit
offline, Pause, station change, error and attempt invalidation still rotate
the playback identity, so an obsolete promise cannot block real offline-to-
online recovery or clear a newer pending identity after settlement. This
does not confer readiness or alter existing media admission, announcement
queue, linked selection, explicit Pause or retry backoff policies.
Synthetic tests cover duplicate online in initial/retry pending, actual
observed offline/online replacement, obsolete resolution, rejected pending attempts and explicit Pause.
The prepared DOM fixture uses fake media promises and intercepted timers
only; no browser execution, real stream or media timing is claimed. A fulfilled but not yet ready/playing
attempt is not an unresolved promise; that distinct interval retains
previous behavior and is not claimed protected by this follow-on.

### Focus continuity when a verified link is retired (prospective)

When an actually focused visible readonly station link is invalidated or
rotated, or a focused enabled Show control becomes disabled, the link
still clears/hides exactly as before. While the same visible page,
selection and verification epoch remain current, and focus has not moved
to another control, keyboard focus returns to enabled Show for a new
verified available capability or to station search when no capability
remains. A fresh link is never automatically shown. Hidden/pagehide or
changed selection/epoch and already acquired unrelated focus never grant
focus restoration; returning online/visible does not restore retired
focus automatically. No copy/share/play API or playback change.
Fake DOM retirement tests model focus falling back to body; the prepared
disposable native fixture uses synthetic catalog responses and real DOM
selectors only. It was not executed, and no universal browser/accessibility
or real media behavior is claimed.

### Coherent favorite catalog identity (candidate)

A saved favorite is a canonical, coherent company/station pair. A current
catalog row with contradictory public company aliases or an exact duplicate
pair cannot label, filter, or toggle that stored key. The manager shows the
unavailable saved identity itself until a unique coherent row returns; explicit
manager removal and clear still work. The saved list is never migrated or
automatically deleted. Distinct coherent companies sharing a slug retain
separate favorite identities, even when slug-addressed playback is ambiguous.
These changes are local favorite presentation/admission only. Synthetic catalog
and storage tests exercise exact previous wrong-key mutation, duplicate labels,
restoration, and valid choices; the prepared native browser fixture is syntax
checked only, with no actual browser or media execution.

### Localized Media Session metadata (candidate)

While an exact automatic announcement is active, the static Media Session
album suffix follows the listener's English, Russian or Tajik interface
language, independently of the existing announcement title fallback. Ordinary
station metadata retains the WAYLINE RADIO brand; retired or stale
announcement identity does not retain the suffix. No media action handler,
playback, source, fetching or admission changes. Synthetic metadata tests
exercise language changes and retirement; the prepared source-only native
fixture uses an inert page-local metadata sink and fake media transport,
not an actual platform Media Session, lock screen or audio device.

### Selection-scoped Media Session actions (candidate)

Play and Pause handlers are installed for the current selected station/source
lifetime and retired before replacement, clear, or pagehide. Returning to the
page installs fresh handlers for a retained station without invoking Play.
Ordinary hidden-tab listening and metadata-only refresh preserve the current
handler; deliberate replacement (including the same URL after an intervening
selection) does not. Callback retirement does not depend on successful
platform unregistration. Current actions still call the existing transport
controls; no source is attached by handler installation and no new playback,
permission, audio or network authority is introduced.

Synthetic tests retain old JavaScript callback functions across these
transitions; a prepared native fixture uses an inert page-local registry
and synthetic media. Neither identifies the original station of an OS event
that the platform dispatches to a newly registered callback, nor verifies
actual lock-screen, media-key or mobile behavior.

### Announcement readiness and truthful active metadata (candidate)

The fulfilled automatic announcement attempt may later buffer while the
browser still reports it as unpaused. Active title and album projection now
require the current confirmed attempt, matching bound source and observed
readyState >= 3. At lower readiness, the listener shows a localized company
announcement buffering message and ordinary selected-station Media Session
metadata. Current media playing/pause/waiting/stalled notifications refresh
presentation from current properties, not claimed originating-event identity.
No retry, pause, volume, queue, transport or deadline behavior changes. A
synthetic readiness transition is not proof of audible content or receiver
delivery; native acceptance uses fake transport and inert metadata only.

### Music now-playing evidence (future, not implemented)

The current station-list endpoint supplies station/company names and slugs,
description, stream URL/type/status and a managed mount presence hint. It has
no track occurrence or title. The single-station endpoint is also not track
evidence. The broadcaster currently rights-checks tracks, resolves managed
files, groups only ID/file, shuffles a looping ffconcat list and monitors
FFmpeg output-time/size/progress. Progress is not a confirmed input file
boundary or proof of receiver playback; the API stream proxy emits a fixed
ICY station name, not per-track metadata. Do not infer a track from inventory
order, planned scheduling, a wall clock or a live mount.

A future managed-source observation needs a real playout boundary witness,
bound to the exact active station/company/mount and current rights-cleared
file occurrence. Use a fenced source generation and strictly advancing
sequence within that generation, an opaque occurrence identity, bounded
public title/artist, observation time and bounded freshness; only expose
public metadata, never local file paths, rights proofs or owner credentials.
The API must invalidate unknown, expired, replaced or retired observations
on source restart, lock loss, stale progress, rights revocation or ambiguous
boundary. Reject stale sequence/generation and scope mismatches. An external
configured URL does not gain this capability via arbitrary network probing.

The listener may then present fresh managed-source metadata as
"Station reports" separately from browser-ready transport, not as guaranteed
audio arriving at a delayed receiver. It must fall back to selected station
and unknown track on stale/out-of-order responses or selection/source/page
replacement; a locally confirmed announcement has priority only while
actually ready. Acceptance tests should cover exact occurrence boundaries,
same-title consecutive occurrences, repeated loops, clock rollback and expiry,
owner/source ABA, lost lock, rights changes, duplicate/out-of-order events,
external stations, stale catalog and listener buffer delay. This needs a
separate reviewed source/API contract and actual playout/receiver testing.
