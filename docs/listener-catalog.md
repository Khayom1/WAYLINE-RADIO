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
