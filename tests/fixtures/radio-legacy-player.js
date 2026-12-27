// Inert synthetic stale-entry control. The browser must reject these bytes under the current player integrity pin.
// This intentionally does not load the historical DOM renderer or any network/media resources.
window.waylineStaleEntryExecuted = true;
