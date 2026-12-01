ALTER TABLE station_listen_sessions
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_station_listen_sessions_open_last_seen
  ON station_listen_sessions(last_seen_at)
  WHERE ended_at IS NULL;
