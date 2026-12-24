-- Existing records reflect successful HTTP stream connections (possibly empty).
-- New records explicitly mark that forwarding of a nonempty payload began.
ALTER TABLE station_listen_sessions
  ADD COLUMN IF NOT EXISTS measurement_kind TEXT NOT NULL DEFAULT 'legacy_connection'
  CHECK (measurement_kind IN ('legacy_connection','payload_forwarded'));
