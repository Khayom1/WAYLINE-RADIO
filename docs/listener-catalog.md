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
the interface shows a warning. Clearing browser site data removes saved favorites.

The existing catalog status continues to distinguish demo, stale, loading and
unavailable catalogs from an empty search result. Unchanged catalog polls avoid
rebuilding the card list. A changed list attempts to retain focus on the same
control if it is still visible. Real-browser keyboard, mobile viewport and
PWA update acceptance remain required; Node fixtures do not establish those
native behaviors or real stream performance.
