CREATE INDEX IF NOT EXISTS idx_station_listen_sessions_ended
  ON station_listen_sessions(ended_at)
  WHERE ended_at IS NOT NULL;
