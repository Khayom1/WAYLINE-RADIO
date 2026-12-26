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
Search text and filter selection are not saved. If the browser denies storage
or another tab changes the stored favorites, new changes remain in this tab and
the interface shows a warning. Open **Manage favorites** to remove any saved identity, including a station
that is no longer listed, with no change to playback. **Clear all favorites**
requires confirmation. A local storage conflict never overwrites another tab's
saved snapshot; the manager displays that the change is tab-only. An explicitly
confirmed clear can also reset a known malformed saved list, provided it has not
changed since loading. Clearing browser site data also removes saved favorites.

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
