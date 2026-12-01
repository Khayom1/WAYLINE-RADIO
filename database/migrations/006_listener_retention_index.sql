CREATE INDEX IF NOT EXISTS idx_station_listen_sessions_started
  ON station_listen_sessions(started_at);
